/** 星驰等网关按 User-Agent 放行编程客户端；过旧 UA 会 403 client_not_allowed。 */

const DEFAULT_OPENCODE_UA = "opencode/2.5.0";
const DEFAULT_ASTRA63_UA = "codex_cli_rs/0.177.4";

function envUserAgent(): string | undefined {
  const v = process.env.AI_USER_AGENT?.trim();
  return v || undefined;
}

function isAstra63Model(model: string): boolean {
  const m = model.toLowerCase();
  return m.includes("gpt-6.3-astra") || m.includes("6.3-astra");
}

/** 出站 Responses API 的 User-Agent（可被 AI_USER_AGENT 全局覆盖）。 */
export function resolveOutboundUserAgent(
  model: string,
  configured?: string,
): string {
  const fromEnv = envUserAgent();
  if (fromEnv) return fromEnv;

  if (isAstra63Model(model)) {
    const codexUa = process.env.AI_CODEX_CLI_UA?.trim();
    return codexUa || DEFAULT_ASTRA63_UA;
  }

  let ua = (configured?.trim() || DEFAULT_OPENCODE_UA).replace(/\s+/g, " ");
  const match = /^opencode\/(\d+)/i.exec(ua);
  if (match && Number(match[1]) < 2) {
    ua = DEFAULT_OPENCODE_UA;
  }
  return ua;
}