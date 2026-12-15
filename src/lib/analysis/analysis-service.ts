import type { AnalysisConfig } from "@/types/config";
import type { PortfolioSnapshot, PositionRow } from "@/types/portfolio";

export function allocationBreakdown(snap: PortfolioSnapshot) {
  if(!snap.totals.总市值)return [];
  const total = snap.totals.总市值;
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
  if(!snap.totals.总市值)return [];
  const total = snap.totals.总市值;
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
          totalPnl !== 0 && !snap.rows.some(x=>(x.浮动盈亏??0)*totalPnl<0)
            ? Number((((r.浮动盈亏 as number) / totalPnl) * 100).toFixed(2))
            : null,
      }))
      .sort((a, b) => Math.abs(b.浮动盈亏) - Math.abs(a.浮动盈亏));

  return pick(snap.rows);
}

export function buildAlerts(
  snap: PortfolioSnapshot,
  config: AnalysisConfig,
) {
  const alerts: { level: "warn" | "info"; title: string; detail: string }[] =
    [];
  if(config.alerts.paused)return [];
  const dropPct = config.alerts.drop_pct;

  for(const row of snap.rows){
 if(row.份额&&(!row.净值日期||Date.now()-Date.parse(row.净值日期)>config.alerts.stale_nav_days*86400000))alerts.push({title:row.名称+' 净值待更新',level:'info',detail:row.净值日期??'暂无净值日期'})
 }
  for (const row of snap.fundRows) {
    if (row.收益率 != null && row.收益率 <= -dropPct) {
      alerts.push({
        level: "warn",
        title: `${row.名称} 持仓亏损达到阈值`,
        detail: `收益率 ${row.收益率}%（阈值 -${dropPct}%）`,
      });
    }
  }

  for (const item of snap.items) {
    if(!item.shares)continue;
    if (item.kind === "bank_wm" && item.maturity_date) {
      const days =
        (new Date(item.maturity_date).getTime() - Date.now()) /
        (86400 * 1000);
      if (days >= -1 && days <= config.alerts.maturity_days) {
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