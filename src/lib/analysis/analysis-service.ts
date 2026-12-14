import type { AnalysisConfig } from "@/types/config";
import type { PortfolioSnapshot, PositionRow } from "@/types/portfolio";

export function allocationBreakdown(snap: PortfolioSnapshot) {
  const total = snap.totals.总市值 ?? 0;
  const rows = [
    { 类目: "基金", 市值: snap.fundTotals.总市值 ?? 0 },
    { 类目: "银行理财", 市值: snap.bankTotals.总市值 ?? 0 },
  ];
  return rows.map((r) => ({
    ...r,
    占比: total > 0 ? Number(((r.市值 / total) * 100).toFixed(2)) : 0,
  }));
}

export function allocationGap(
  snap: PortfolioSnapshot,
  targets: Record<string, number>,
) {
  const breakdown = allocationBreakdown(snap);
  const total = snap.totals.总市值 ?? 0;
  return breakdown.map((b) => {
    const targetPct = targets[b.类目] ?? 0;
    const targetValue = (total * targetPct) / 100;
    return {
      类目: b.类目,
      当前占比: b.占比,
      目标占比: targetPct,
      偏离百分点: Number((b.占比 - targetPct).toFixed(2)),
      建议调整金额: Number((b.市值 - targetValue).toFixed(2)),
    };
  });
}

export function contributionRows(snap: PortfolioSnapshot) {
  const totalPnl = snap.totals.浮动盈亏 ?? 0;
  const pick = (rows: PositionRow[]) =>
    rows
      .filter((r) => r.浮动盈亏 != null)
      .map((r) => ({
        名称: r.名称,
        代码: r.代码,
        浮动盈亏: r.浮动盈亏 as number,
        贡献度:
          totalPnl !== 0
            ? Number((((r.浮动盈亏 as number) / totalPnl) * 100).toFixed(2))
            : 0,
      }))
      .sort((a, b) => b.浮动盈亏 - a.浮动盈亏);

  return pick(snap.rows);
}

export function buildAlerts(
  snap: PortfolioSnapshot,
  config: AnalysisConfig,
) {
  const alerts: { level: "warn" | "info"; title: string; detail: string }[] =
    [];
  const dropPct = config.alerts.drop_pct;

  for (const row of snap.fundRows) {
    if (row.收益率 != null && row.收益率 <= -dropPct) {
      alerts.push({
        level: "warn",
        title: `${row.名称} 回撤偏大`,
        detail: `收益率 ${row.收益率}%（阈值 -${dropPct}%）`,
      });
    }
  }

  for (const item of snap.items) {
    if (item.kind === "bank_wm" && item.maturity_date) {
      const days =
        (new Date(item.maturity_date).getTime() - Date.now()) /
        (86400 * 1000);
      if (days <= config.alerts.maturity_days) {
        alerts.push({
          level: "info",
          title: `${item.name} 即将到期`,
          detail: `到期日 ${item.maturity_date}`,
        });
      }
    }
  }

  return alerts;
}