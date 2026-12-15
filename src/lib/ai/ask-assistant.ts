import { buildPortfolioContext } from "./build-portfolio-context";
import { resolveOutboundUserAgent } from "./outbound-user-agent";
import { loadAiConfig, resolveProvider } from "./load-ai-config";
import {
  callResponsesWithRetry,
  streamResponses,
  type ResponsesInputMessage,
} from "./responses-client";

export const PRESET_PROMPTS = [
 {key:'monthly',label:'解释本月盈亏',text:'请按本月账本解释盈亏和主要贡献项，列出起止日和数据缺口，附上[收益明细](/#ledger)。'},
  {
    key: "full",
    label: "全面诊断",
    text: "请基于我的全部持仓做一次全面诊断：加仓/减仓优先级，以及近一年本可买卖却未操作的关键点。",
  },
  {
    key: "buy",
    label: "该加仓谁",
    text: "只回答现在更适合加仓的标的，按优先级排序，并说明仓位建议与风险。",
  },
  {
    key: "sell",
    label: "该减仓谁",
    text: "只回答现在更适合减仓或卖出的标的，按优先级排序，并说明理由。",
  },
  {
    key: "missed",
    label: "历史错失点",
    text: "复盘近一年：哪些时段本该买入或卖出但按当前持仓/成本看可能没操作？给出日期区间与事后结果。",
  },
] as const;

export interface AskAssistantInput {
  message: string;
  history?: { role: "user" | "assistant"; content: string }[];
  includePortfolio?: boolean;
  providerId?: string;
  model?: string;
}

export interface AskAssistantResult {
  reply: string;
  model: string;
  provider: string;
  provider_label: string;
  endpoint: string;
  context_summary: Record<string, unknown>;
}

export type AskAssistantCallbacks = {
  onDelta?: (chunk: string) => void;
  onStatus?: (phase: string, detail?: string) => void;
};

export async function askAssistant(
  input: AskAssistantInput,
  callbacks?: AskAssistantCallbacks | ((chunk: string) => void),
): Promise<AskAssistantResult> {
  const onDelta =
    typeof callbacks === "function" ? callbacks : callbacks?.onDelta;
  const onStatus =
    typeof callbacks === "function" ? undefined : callbacks?.onStatus;
  const cfg = await loadAiConfig();
  const provider = resolveProvider(cfg, {
    providerId: input.providerId,
    model: input.model,
  });
  if (!provider.api_key) throw new Error("本站暂未启用 AI 助手");
  let context: Record<string, unknown> | null = null;
  let contextBlock = "";
  if (input.includePortfolio !== false) {
    onStatus?.("context", "正在读取持仓与分析数据…");
    context = await buildPortfolioContext();
    contextBlock =
      "以下是系统读取到的最新持仓与分析数据（JSON）：\n" +
      JSON.stringify(context, null, 0);
    onStatus?.(
      "model",
      "已发起大模型请求，等待首字（推理模型常见需 1～3 分钟）…",
    );
  }

  const messages: ResponsesInputMessage[] = [];
  for (const item of (input.history ?? []).slice(-6)) {
    if (
      (item.role === "user" || item.role === "assistant") &&
      item.content.trim()
    ) {
      let content = item.content.trim();
      if (content.length > 4000) content = `${content.slice(0, 4000)}…`;
      messages.push({ role: item.role, content });
    }
  }
  const userParts = [contextBlock, input.message.trim()].filter(Boolean);
  messages.push({ role: "user", content: userParts.join("\n\n") });

  const streamOpts = {
    baseUrl: provider.base_url,
    apiKey: provider.api_key,
    userAgent: resolveOutboundUserAgent(
      provider.model,
      provider.user_agent || cfg.user_agent,
    ),
    model: provider.model,
    messages,
    timeoutSec: provider.timeout_sec,
  };

  const reply = onDelta
    ? await streamResponses(streamOpts, onDelta)
    : await callResponsesWithRetry(streamOpts);

  return {
    reply,
    model: provider.model,
    provider: provider.id,
    provider_label: provider.label,
    endpoint: "responses.stream",
    context_summary: {
      持仓数: (context?.持仓明细 as unknown[])?.length ?? 0,
      总市值: (context?.组合汇总 as { 总市值?: number })?.总市值,
    },
  };
}