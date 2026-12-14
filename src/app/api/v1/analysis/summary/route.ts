import { protect } from "@/lib/api/protect";
import { jsonOk } from "@/lib/api/handler";
import {
  allocationBreakdown,
  allocationGap,
  buildAlerts,
  contributionRows,
} from "@/lib/analysis/analysis-service";
import { loadPortfolio } from "@/lib/portfolio/load-portfolio";
import { readJson } from "@/lib/storage/json-store";
import type { AnalysisConfig } from "@/types/config";

async function handleGET() {
  const [snap, config] = await Promise.all([
    loadPortfolio(),
    readJson<AnalysisConfig>("analysis_config.json", {
      target_allocation: { 基金: 75, 银行理财: 25 },
      alerts: {
        drop_pct: 5,
        drop_lookback: "近1月",
        maturity_days: 14,
        stale_nav_days: 7,
      },
    }),
  ]);

  return jsonOk({
    breakdown: allocationBreakdown(snap),
    gap: allocationGap(snap, config.target_allocation),
    contributions: contributionRows(snap),
    alerts: buildAlerts(snap, config),
  });
}
export const GET = protect(handleGET);
