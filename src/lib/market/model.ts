import type { PortfolioSnapshot, WatchlistItem } from "@/types/portfolio";
export const ids = [
  "sh000001",
  "sh000300",
  "sz399001",
  "sz399006",
  "hkHSI",
  "hkHSTECH",
  "us.INX",
  "us.IXIC",
  "us.DJI",
  "gds_AU9999",
  "hf_XAU",
] as const;
export type Id = (typeof ids)[number];
export const labels: Record<Id, string> = {
  sh000001: "上证指数",
  sh000300: "沪深300",
  sz399001: "深证成指",
  sz399006: "创业板指",
  hkHSI: "恒生指数",
  hkHSTECH: "恒生科技",
  "us.INX": "标普500",
  "us.IXIC": "纳斯达克综合",
  "us.DJI": "道琼斯工业",
  gds_AU9999: "上海金 Au99.99",
  hf_XAU: "伦敦现货金",
};
export const groups = ["A 股", "港股", "美股", "黄金"];
export const group = (id: Id) =>
  groups[
    id.startsWith("us") ? 2 : id.startsWith("hk") ? 1 : id.includes("_") ? 3 : 0
  ];
export type Quote = {
  price: number;
  previous: number;
  pct: number;
  time: string;
  source: string;
};
export type Board = { quotes: Partial<Record<Id, Quote>>; asOf: number };
export function reference(item: WatchlistItem): Id | undefined {
  if (item.kind === "bank_wm") return;
  if (item.benchmark)
    return item.benchmark === "none" ? undefined : item.benchmark;
  const n = item.name.replace(/\s/g, "");
  if (
    /债|货币|黄金股|金矿|杠杆|反向|中证|科创|创业板50|恒生中国|恒生医疗|恒生国企|恒生互联网|上证50|深证100/.test(
      n,
    )
  )
    return;
  if (/黄金/.test(n)) return /国际|全球|美元/.test(n) ? "hf_XAU" : "gds_AU9999";
  if (/恒生科技|恒科/.test(n)) return "hkHSTECH";
  if (/恒生指数|恒指|恒生ETF/i.test(n)) return "hkHSI";
  if (/标普500|S&P500/i.test(n)) return "us.INX";
  if (/纳斯达克|纳指/.test(n)) return "us.IXIC";
  if (/道琼斯工业/.test(n)) return "us.DJI";
  if (/沪深300/.test(n)) return "sh000300";
  if (/创业板/.test(n)) return "sz399006";
  if (/上证综|上证指数/.test(n)) return "sh000001";
  if (/深证成指/.test(n)) return "sz399001";
}
export function day(timestamp: number, us = false) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: us ? "America/New_York" : "Asia/Shanghai",
  }).format(timestamp);
}
export function estimate(data: PortfolioSnapshot, board: Board) {
  const today = day(board.asOf);
  const rows = data.items
    .map((item, i) => {
      const row = data.rows[i],
        id = reference(item),
        q = id && board.quotes[id];
      const nav = row.净值日期,
        value = row.市值;
      const skip = (reason: string) => ({
        item,
        id,
        amount: null,
        reason,
        rate: null,
      });
      if (item.kind === "bank_wm") return skip("银行理财");
      if (!item.shares) return skip("未持有");
      if (item.fixed_nav) return skip("手动净值");
      if (!nav || value == null) return skip("暂无净值");
      if (nav === today && row.估算日盈亏 != null)
        return {
          item,
          id,
          amount: row.估算日盈亏,
          reason: "今日已公布",
          rate: row.日涨跌,
        };
      if (!id)
        return skip(item.benchmark === "none" ? "已关闭估算" : "未选参考指数");
      if (!q) return skip("行情缺失");
      const tradeDay = q.time.slice(0, 10);
      if (tradeDay !== day(board.asOf, id.startsWith("us")))
        return skip("非当日报价");
      if (nav >= tradeDay) return skip("净值已覆盖");
      if (Date.parse(tradeDay) - Date.parse(nav) > 7 * 86400000)
        return skip("净值超过 7 天");
      return {
        item,
        id,
        amount: Math.round(value * q.pct) / 100,
        reason: labels[id] + (item.benchmark ? " · 指定" : " · 匹配"),
        rate: q.pct,
      };
    })
    .sort((a, b) => Math.abs(b.amount ?? 0) - Math.abs(a.amount ?? 0));
  const covered = rows.filter((r) => r.amount != null);
  return {
    rows,
    count: covered.length,
    total: covered.length
      ? covered.reduce((s, r) => s + (r.amount ?? 0), 0)
      : null,
  };
}
