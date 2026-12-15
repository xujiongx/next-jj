export interface AssistantStreamDone {
  reply: string;
  model: string;
  provider: string;
  provider_label?: string;
  endpoint: string;
  context_summary?: Record<string, unknown>;
}

export async function askAssistantStream(
  body: {
    message: string;
    model?: string;
    provider?: string;
    chatId?: string | null;
    version?: number;
    history?: { role: "user" | "assistant"; content: string }[];
  },
  handlers: {
    onDelta: (delta: string) => void;
    onStatus?: (phase: string, detail?: string) => void;
    onDone?: (result: AssistantStreamDone) => void;
    onError?: (message: string) => void;
  },
): Promise<AssistantStreamDone> {
  const res = await fetch("/api/v1/assistant/ask", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify({ ...body, stream: true }),
  });

  if (!res.ok || !res.body) {
    const err = await res.json().catch(() => null);
    const msg =
      err && err.ok === false ? err.error.message : `HTTP ${res.status}`;
    handlers.onError?.(msg);
    throw new Error(msg);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let donePayload: AssistantStreamDone | null = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      const lines = block.split("\n");
      let event = "message";
      let data = "";
      for (const line of lines) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        if (line.startsWith("data:")) data += line.slice(5).trim();
      }
      if (!data) continue;
      try {
        const parsed = JSON.parse(data) as Record<string, unknown>;
        if (event === "status" && parsed.phase) {
          handlers.onStatus?.(
            String(parsed.phase),
            parsed.detail != null ? String(parsed.detail) : undefined,
          );
        } else if (event === "delta" && parsed.delta) {
          handlers.onDelta(String(parsed.delta));
        } else if (event === "done") {
          donePayload = parsed as unknown as AssistantStreamDone;
          handlers.onDone?.(donePayload);
        } else if (event === "error") {
          const msg = String(parsed.message ?? "流式错误");
          handlers.onError?.(msg);
          throw new Error(msg);
        }
      } catch (e) {
        if (e instanceof SyntaxError) continue;
        throw e;
      }
    }
  }

  if (!donePayload) {
    throw new Error("未收到完整响应");
  }
  return donePayload;
}
