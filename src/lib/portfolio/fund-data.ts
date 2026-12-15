import type { NavPoint, PositionRow, WatchlistItem } from "@/types/portfolio";
import type { PortfolioTotals } from "@/types/portfolio";

const FUND_LABEL = "基金" as const;
const BANK_LABEL = "银行理财" as const;

export function normalizeCode(code: string): string {
  const text = String(code || "").trim();
  if (/^\d+$/.test(text)) return text.padStart(6, "0");
  return text.toUpperCase();
}

export function isManualNav(item: WatchlistItem): boolean {
  return item.kind === "bank_wm" || !!item.fixed_nav;
}

export function itemCategory(item: WatchlistItem): typeof FUND_LABEL | typeof BANK_LABEL {
  return item.kind === "bank_wm" ? BANK_LABEL : FUND_LABEL;
}

/**
 * Demo NAV series when akshare bridge is unavailable.
 * Replace with `FUND_DATA_URL` upstream in production (see docs).
 */
export function demoNavHistory(item: WatchlistItem, days = 90): NavPoint[] {
  const base = item.fixed_nav ?? item.cost_nav * 1.02;
  const points: NavPoint[] = [];
  const now = new Date();
  for (let i = days; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const wave = Math.sin(i / 7) * 0.012 + (i % 13) * 0.0003;
    const nav = Number((base * (1 + wave)).toFixed(4));
    const prev = points.at(-1)?.nav;
    const dailyReturnPct =
      prev != null ? Number((((nav - prev) / prev) * 100).toFixed(2)) : 0;
    points.push({
      date: d.toISOString().slice(0, 10),
      nav,
      dailyReturnPct,
    });
  }
  return points;
}

export function latestNav(points: NavPoint[]): NavPoint | undefined {
  return points.at(-1);
}

export function buildPositionRow(
  item: WatchlistItem,
  navPoints: NavPoint[],
): PositionRow {
  const category = itemCategory(item);
  const latest = latestNav(navPoints);
  const latestNavVal =
    isManualNav(item)
      ? (item.fixed_nav ?? item.cost_nav)
      : (latest?.nav ?? null);

  const shares = item.shares;
  const cost = shares * item.cost_nav;
  const marketValue =
    shares===0?0: latestNavVal != null ? shares * latestNavVal : null;
  const pnl =
    marketValue != null ? marketValue - cost : null;
  const returnPct =
    marketValue != null && cost > 0
      ? Number((((marketValue - cost) / cost) * 100).toFixed(2))
      : null;
  const dailyPct = isManualNav(item) ? null : (latest?.dailyReturnPct ?? null);
  const estDailyPnl =
    marketValue != null && dailyPct != null
      ? dailyPct > -100 ? Number(((marketValue * dailyPct) / (100 + dailyPct)).toFixed(2)) : null
      : null;

  return {
    类目: category,
    代码: normalizeCode(item.code),
    名称: item.name,
    份额: shares,
    成本净值: item.cost_nav,
    最新净值: latestNavVal,
    净值日期:latest?.date??item.nav_updated_at??null,
    市值: marketValue != null ? Number(marketValue.toFixed(2)) : null,
    浮动盈亏: pnl != null ? Number(pnl.toFixed(2)) : null,
    收益率: returnPct,
    日涨跌: dailyPct,
    估算日盈亏: estDailyPnl,
  };
}

export function portfolioTotals(rows: PositionRow[]): PortfolioTotals {
  let market = 0;
  let cost = 0;
  let estDaily = 0;
  let hasMarket = false;
  let hasCost = false;

  for (const r of rows) {
    if (r.市值 != null) {
      market += r.市值;
      hasMarket = true;
    }
    cost += r.份额 * r.成本净值;
    hasCost = true;
    if (r.估算日盈亏 != null) estDaily += r.估算日盈亏;
  }

  const complete = rows.every((row) => row.市值 != null);
  const pnl = hasMarket && complete ? market - cost : null;
  const returnPct =
    hasMarket && complete && cost > 0
      ? Number((((market - cost) / cost) * 100).toFixed(2))
      : null;

  return {
    总市值: complete && hasMarket ? Number(market.toFixed(2)) : null,
    总成本: hasCost ? Number(cost.toFixed(2)) : null,
    浮动盈亏: pnl != null ? Number(pnl.toFixed(2)) : null,
    收益率: returnPct,
    估算日盈亏: complete && rows.some(r=>r.份额>0&&r.估算日盈亏!=null)&&rows.every(r=>!r.份额||r.估算日盈亏!=null) ? Number(estDaily.toFixed(2)) : null,
  };
}

export { FUND_LABEL, BANK_LABEL };