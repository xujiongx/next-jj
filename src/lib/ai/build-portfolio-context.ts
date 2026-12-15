import {
  allocationBreakdown,
  allocationGap,
  buildAlerts,
  contributionRows,
} from "@/lib/analysis/analysis-service";
import {
  dailySnapshotRows,
  latestChangeSummary,
  loadAssetSnapshots,
} from "@/lib/portfolio/asset-snapshot-service";
import { getPortfolioForContext } from "@/lib/portfolio/load-portfolio";
import {readBook} from '@/lib/portfolio/book-store';
import {report} from '@/lib/portfolio/ledger';
import {day} from '@/lib/market/model';
import {requireUser} from '@/lib/auth/session';
import { readJson } from "@/lib/storage/json-store";
import type { AnalysisConfig } from "@/types/config";
import type { PortfolioSnapshot, PositionRow } from "@/types/portfolio";
import { navOpportunityHints } from "./nav-opportunity-hints";

function round(v: unknown, n = 2): number | null {
  if (v == null) return null;
  const x = Number(v);
  if (!Number.isFinite(x)) return null;
  return Math.round(x * 10 ** n) / 10 ** n;
}

function holdingRow(r: PositionRow) {
  return {
    代码: r.代码,
    名称: r.名称,
    类目: r.类目,
    持有份额: round(r.份额, 4),
    成本净值: round(r.成本净值, 4),
    最新净值: round(r.最新净值, 4),
    净值日期: r.净值日期 ?? "",
    市值: round(r.市值),
    成本: round(r.份额 * r.成本净值),
    浮动盈亏: round(r.浮动盈亏),
    "收益率%": round(r.收益率),
    "日涨跌%": round(r.日涨跌),
    "近1月%": round(r.近1月),
    "近3月%": round(r.近3月),
    "近1年%": round(r.近1年),
  };
}

const defaultAnalysis: AnalysisConfig = {
  target_allocation: { 基金: 75, 银行理财: 25 },
  alerts: {
    drop_pct: 5,
    drop_lookback: "近1月",
    maturity_days: 14,
    stale_nav_days: 7,
  },
};

export async function buildPortfolioContext(
  snap?: PortfolioSnapshot,
): Promise<Record<string, unknown>> {
  const portfolio = snap ?? (await getPortfolioForContext());
  const cfg = await readJson<AnalysisConfig>("analysis_config.json", defaultAnalysis);
  const snapshots = (await loadAssetSnapshots()).filter(s=>s.source==='live');
 const today=day(Date.now());
 const monthly=report((await readBook((await requireUser()).id)).events,portfolio.navMap??{},today.slice(0,7)+'-01',today);
  const targets = cfg.target_allocation;

  const gap = allocationGap(portfolio, targets).map((g) => ({
    类目: g.类目,
    市值: round(
      g.类目 === "基金"
        ? portfolio.fundTotals.总市值
        : portfolio.bankTotals.总市值,
    ),
    "实际%": g.当前占比,
    "目标%": g.目标占比,
    "偏离%": g.偏离百分点,
    目标市值: round(
      (portfolio.totals.总市值 ?? 0) * (g.目标占比 / 100),
    ),
  }));

  return {
    组合汇总: {
      总市值: round(portfolio.totals.总市值),
      总成本: round(portfolio.totals.总成本),
      浮动盈亏: round(portfolio.totals.浮动盈亏),
      "收益率%": round(portfolio.totals.收益率),
      估算日盈亏: round(portfolio.totals.估算日盈亏),
      基金市值: round(portfolio.fundTotals.总市值),
      基金盈亏: round(portfolio.fundTotals.浮动盈亏),
      理财市值: round(portfolio.bankTotals.总市值),
      理财盈亏: round(portfolio.bankTotals.浮动盈亏),
    },
    持仓明细: [...portfolio.rows]
      .sort((a, b) => (b.市值 ?? 0) - (a.市值 ?? 0))
      .slice(0, 24)
      .map(holdingRow),
    市值占比: allocationBreakdown(portfolio).map((b) => ({
      类目: b.类目,
      市值: b.市值,
      "占比%": b.占比,
    })),
    类目实际vs目标: gap,
    盈亏贡献: contributionRows(portfolio).slice(0, 12),
    提醒: buildAlerts(portfolio, cfg).map((a) => ({
      级别: a.level,
      标题: a.title,
      说明: a.detail,
    })),
    本月收益:monthly.total?{...monthly.total,rows:undefined,parts:monthly.total.parts.slice(0,10)}:monthly.error,
    较上次记录市值变化非收益: latestChangeSummary(snapshots),
    近30日快照: dailySnapshotRows(snapshots, 30).slice(0, 10),
    历史择时线索_近1年: navOpportunityHints(
      portfolio.fundRows,
      portfolio.navMap ?? {},
    ).slice(0, 8),
    数据说明: [
      "本月盈亏以账本为准；缺少净值、期初或存在调整时请说明缺口，禁止推测历史交易。",
      "基金净值为东方财富历史单位净值",
      "银行理财为手动净值，历史波动按近似处理",
      "历史择时线索由净值局部高低点启发式计算，仅供复盘",
    ],
  };
}