import type { NavPoint, PositionRow } from "@/types/portfolio";
import { periodSlice } from "@/lib/portfolio/period";

export function navOpportunityHints(
  fundRows: PositionRow[],
  navMap: Record<string, NavPoint[]>,
  period = "近1年",
) {
  const hints: Record<string, unknown>[] = [];
  for (const row of fundRows) {
    const code = row.代码;
    const nav = navMap[code];
    if (!nav?.length) continue;
    const hist = periodSlice(nav, period);
    if (hist.length < 10) continue;
    const prices = hist.map((p) => p.nav);
    const dates = hist.map((p) => p.date);
    let lowI = 0;
    let highI = 0;
    prices.forEach((p, i) => {
      if (p < prices[lowI]) lowI = i;
      if (p > prices[highI]) highI = i;
    });
    const last = prices[prices.length - 1];
    const low = prices[lowI];
    const high = prices[highI];
    const cost = row.成本净值;
    const belowCost = cost > 0 ? ((last / cost - 1) * 100) : null;
    hints.push({
      代码: code,
      名称: row.名称,
      成本净值: cost,
      最新净值: Number(last.toFixed(4)),
      "相对成本%": belowCost != null ? Number(belowCost.toFixed(2)) : null,
      近1年最低日: dates[lowI],
      近1年最低净值: Number(low.toFixed(4)),
      "自低点反弹%": low > 0 ? Number((((last / low - 1) * 100)).toFixed(2)) : 0,
      近1年最高日: dates[highI],
      近1年最高净值: Number(high.toFixed(4)),
      "距高点%": high > 0 ? Number((((last / high - 1) * 100)).toFixed(2)) : 0,
    });
  }
  return hints
    .sort(
      (a, b) =>
        Math.abs(Number((b as Record<string, unknown>)["距高点%"] ?? 0)) -
        Math.abs(Number((a as Record<string, unknown>)["距高点%"] ?? 0)),
    )
    .slice(0, 12);
}