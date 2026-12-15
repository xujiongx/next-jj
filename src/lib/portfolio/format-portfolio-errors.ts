const SUBREQUEST_HINT =
  "Cloudflare Worker 子请求数超限（一次加载过多基金净值）。请确认线上已执行 D1 迁移 `0002_fund_nav_cache`、已重新部署，或稍后再试。";

function shortenMessage(message: string): string {
  const m = message.trim();
  if (m.includes("Too many subrequests")) return SUBREQUEST_HINT;
  if (m.length > 120) return `${m.slice(0, 117)}…`;
  return m;
}

export interface PortfolioErrorView {
  codes: string[];
  message: string;
  count: number;
}

/** 合并相同原因，避免每只基金重复一整段 Cloudflare 文案。 */
export function summarizePortfolioErrors(errors: string[]): PortfolioErrorView | null {
  if (!errors.length) return null;

  const codes: string[] = [];
  const byMessage = new Map<string, string[]>();

  for (const line of errors) {
    const match = /^([\w-]+):\s*([\s\S]+)$/.exec(line);
    if (match) {
      const code = match[1];
      const raw = match[2].trim();
      codes.push(code);
      const msg = shortenMessage(raw);
      const list = byMessage.get(msg) ?? [];
      list.push(code);
      byMessage.set(msg, list);
    } else {
      const msg = shortenMessage(line);
      byMessage.set(msg, []);
    }
  }

  const entries = [...byMessage.entries()];
  const [primaryMsg, primaryCodes] = entries[0] ?? ["未知错误", codes];
  const extraKinds = entries.length - 1;

  let message = primaryMsg;
  if (extraKinds > 0) {
    message += `（另有 ${extraKinds} 类错误）`;
  }

  return {
    codes: primaryCodes.length ? primaryCodes : codes,
    message,
    count: codes.length || errors.length,
  };
}