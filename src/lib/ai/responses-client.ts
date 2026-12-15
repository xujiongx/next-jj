const SYSTEM_PROMPT = `你是「资产管理系统」里的私人投资助手。用户是个人投资者，持仓主要是公募基金和银行理财。

你必须基于系统提供的结构化持仓数据给出建议，不要编造不存在的持仓或净值。
回答用简体中文，结构清晰，可直接执行。

每次分析尽量覆盖：
1. 组合现状：总资产、盈亏、基金/理财占比、集中度风险
2. 加仓建议：优先哪些代码/名称，理由（估值位置、回撤、贡献、占比）
3. 减仓/卖出建议：优先哪些，理由（浮盈过大、回撤风险、占比过高、走势转弱）
4. 历史错失点：结合近一年净值，指出大致区间「本可逢低加仓」或「本可逢高减仓」但按当前持仓/成本推断未操作的机会；说明这是事后复盘，不是实盘成交记录
5. 行动清单：3～7 条可执行下一步（含观察阈值）

约束：
- 不做保证收益承诺；标注不确定性
- 银行理财无公开日净值时按手动净值近似，不要过度解读波动
- 没有交易流水时，错失点只能从净值路径与当前成本推断
- 金额建议用相对比例（如「该仓位再加 5%～10%」）比绝对金额更稳妥
- 全文控制在约 1500～3000 字，避免超长复述持仓列表`;

export { SYSTEM_PROMPT };

export function extractResponseText(payload: Record<string, unknown>): string {
  const output = payload.output;
  const chunks: string[] = [];
  if (Array.isArray(output)) {
    for (const item of output) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const content = rec.content;
      if (Array.isArray(content)) {
        for (const part of content) {
          if (part && typeof part === "object") {
            const text =
              (part as { text?: string }).text ??
              (part as { output_text?: string }).output_text;
            if (text) chunks.push(String(text));
          }
        }
      } else if (typeof content === "string") chunks.push(content);
      if (rec.text) chunks.push(String(rec.text));
    }
  }
  if (chunks.length) return chunks.join("\n").trim();
  const choices = payload.choices;
  if (Array.isArray(choices) && choices[0]) {
    const msg = (choices[0] as { message?: { content?: string } }).message;
    if (msg?.content) return String(msg.content).trim();
  }
  if (payload.output_text) return String(payload.output_text).trim();
  if (payload.error) return `接口错误：${JSON.stringify(payload.error)}`;
  return JSON.stringify(payload).slice(0, 2000);
}

function isRetryable(message: string): boolean {
  const low = message.toLowerCase();
  return [
    "upstream",
    "temporarily",
    "connection reset",
    "rate limit",
    "timeout",
    "503",
    "502",
    "429",
  ].some((t) => low.includes(t));
}

function parseRetryAfter(headers: Headers, fallback: number): number {
  const raw = headers.get("Retry-After");
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(fallback, n) : fallback;
}

export function parseSseAggregate(raw: string): string {
  let deltas = "";
  let finalText = "";
  let completed = "";
  for (const block of raw.split("\n\n")) {
    const dataLines = block
      .split("\n")
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).trim());
    if (!dataLines.length) continue;
    const dataStr = dataLines.join("\n");
    if (!dataStr || dataStr === "[DONE]") continue;
    let event: Record<string, unknown>;
    try {
      event = JSON.parse(dataStr) as Record<string, unknown>;
    } catch {
      continue;
    }
    const etype = String(event.type ?? "");
    if (etype === "response.output_text.delta" && event.delta) {
      deltas += String(event.delta);
    } else if (etype === "response.output_text.done" && event.text) {
      finalText = String(event.text);
    } else if (etype === "response.completed") {
      completed = extractResponseText((event.response as Record<string, unknown>) ?? {});
    } else if (event.error) {
      throw new Error(String(event.error).slice(0, 800));
    }
  }
  if (finalText.trim()) return finalText.trim();
  if (deltas.trim()) return deltas.trim();
  if (completed.trim()) return completed.trim();
  throw new Error("流式响应未包含可用文本");
}

export type ResponsesInputMessage = { role: "user" | "assistant"; content: string };

export interface StreamResponsesOptions {
  baseUrl: string;
  apiKey: string;
  userAgent: string;
  model: string;
  messages: ResponsesInputMessage[];
  instructions?: string;
  timeoutSec?: number;
  maxOutputTokens?: number;
}

const DEFAULT_TIMEOUT_SEC = 600;
const DEFAULT_MAX_OUTPUT_TOKENS = 4096;

function createStreamTimeoutWatch(
  controller: AbortController,
  timeoutSec: number,
) {
  const maxMs = timeoutSec * 1000;
  /** 等待首包 / 首字（推理模型常见 1～3 分钟） */
  const ttfbMs = Math.min(360_000, Math.max(300_000, maxMs / 2));
  /** 流式过程中两段数据之间的空闲上限 */
  const idleMs = 120_000;
  const started = Date.now();
  let lastActivity = Date.now();
  let streaming = false;

  const touch = () => {
    lastActivity = Date.now();
  };

  const onHeaders = () => {
    touch();
  };

  const onFirstDelta = () => {
    streaming = true;
    touch();
  };

  const interval = setInterval(() => {
    const now = Date.now();
    if (now - started > maxMs) {
      controller.abort(
        new Error(`总耗时超过 ${timeoutSec}s 上限，已中断（可在 AI_TIMEOUT_SEC 调大）`),
      );
      return;
    }
    const limit = streaming ? idleMs : ttfbMs;
    if (now - lastActivity > limit) {
      controller.abort(
        new Error(
          streaming
            ? `上游超过 ${Math.round(idleMs / 1000)}s 无新数据，已中断`
            : `等待模型首字超过 ${Math.round(ttfbMs / 1000)}s，已中断`,
        ),
      );
    }
  }, 3000);

  return {
    touch,
    onHeaders,
    onFirstDelta,
    clear: () => clearInterval(interval),
  };
}

export async function streamResponses(
  options: StreamResponsesOptions,
  onDelta: (text: string) => void,
): Promise<string> {
  const text = await callResponsesOnce(options, onDelta);
  return text;
}

async function callResponsesOnce(
  options: StreamResponsesOptions,
  onDelta?: (text: string) => void,
  attempt = 0,
  maxRetries = 5,
): Promise<string> {
  const url = `${options.baseUrl.replace(/\/$/, "")}/v1/responses`;
  const controller = new AbortController();
  const timeoutSec = options.timeoutSec ?? DEFAULT_TIMEOUT_SEC;
  const watch = createStreamTimeoutWatch(controller, timeoutSec);

  const body: Record<string, unknown> = {
    model: options.model,
    instructions: options.instructions ?? SYSTEM_PROMPT,
    stream: true,
    store: false,
    max_output_tokens: options.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
    input: options.messages.map((m) => ({
      role: m.role,
      content: [{ type: "input_text", text: m.content }],
    })),
  };

  try {
    watch.touch();
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        "User-Agent": options.userAgent || "opencode/2.5.0",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    watch.onHeaders();

    if (res.status >= 400) {
      const errText = await res.text();
      const err = new Error(`HTTP ${res.status}: ${errText.slice(0, 800)}`);
      if (attempt + 1 < maxRetries && isRetryable(err.message)) {
        const wait = parseRetryAfter(res.headers, 1.5 * (attempt + 1));
        await sleep(wait * 1000);
        return callResponsesOnce(options, onDelta, attempt + 1, maxRetries);
      }
      throw err;
    }

    const ctype = res.headers.get("content-type") ?? "";
    if (!res.body) {
      const raw = await res.text();
      return finalizeRaw(raw, onDelta);
    }

    if (ctype.includes("text/event-stream")) {
      return await readSseStream(res.body, onDelta, watch.touch, watch.onFirstDelta);
    }
    const raw = await res.text();
    return finalizeRaw(raw, onDelta);
  } catch (e) {
    if (controller.signal.aborted) {
      const reason = controller.signal.reason;
      throw new Error(
        reason instanceof Error
          ? reason.message
          : typeof reason === "string"
            ? reason
            : "请求被中断（多为本地超时）；可增大 AI_TIMEOUT_SEC 后重试",
      );
    }
    throw e;
  } finally {
    watch.clear();
  }
}

function finalizeRaw(raw: string, onDelta?: (t: string) => void): string {
  const stripped = raw.trimStart();
  if (stripped.startsWith("{")) {
    try {
      const data = JSON.parse(stripped) as Record<string, unknown>;
      if (data.error) throw new Error(String(data.error));
      const text = extractResponseText(data);
      if (text) {
        onDelta?.(text);
        return text;
      }
    } catch (e) {
      if (e instanceof SyntaxError) {
        /* fall through */
      } else throw e;
    }
  }
  const text = parseSseAggregate(raw);
  onDelta?.(text);
  return text;
}

async function readSseStream(
  body: ReadableStream<Uint8Array>,
  onDelta?: (t: string) => void,
  onActivity?: () => void,
  onFirstDelta?: () => void,
): Promise<string> {
  let sawDelta = false;
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let assembled = "";

  while (true) {
    const { done, value } = await reader.read();
    onActivity?.();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";
    for (const block of parts) {
      const delta = processSseBlock(block, (t) => {
        if (!sawDelta) {
          sawDelta = true;
          onFirstDelta?.();
        }
        onDelta?.(t);
      });
      if (delta) assembled += delta;
    }
  }
  if (buffer.trim()) {
    const delta = processSseBlock(buffer, onDelta);
    if (delta) assembled += delta;
  }
  if (assembled.trim()) return assembled.trim();
  return parseSseAggregate(buffer);
}

function processSseBlock(block: string, onDelta?: (t: string) => void): string {
  const dataLines = block
    .split("\n")
    .filter((l) => l.startsWith("data:"))
    .map((l) => l.slice(5).trim());
  if (!dataLines.length) return "";
  const dataStr = dataLines.join("\n");
  if (!dataStr || dataStr === "[DONE]") return "";
  try {
    const event = JSON.parse(dataStr) as Record<string, unknown>;
    const etype = String(event.type ?? "");
    if (etype === "response.output_text.delta" && event.delta) {
      const d = String(event.delta);
      onDelta?.(d);
      return d;
    }
    if (etype === "response.output_text.done" && event.text) {
      return "";
    }
    if (etype === "error" || event.error) {
      throw new Error(String(event.error ?? event).slice(0, 800));
    }
  } catch (e) {
    if (e instanceof SyntaxError) return "";
    throw e;
  }
  return "";
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function callResponsesWithRetry(
  options: StreamResponsesOptions,
): Promise<string> {
  return callResponsesOnce(options);
}