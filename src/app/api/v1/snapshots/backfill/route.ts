import { protect } from "@/lib/api/protect";
import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api/handler";
import { backfillAssetSnapshots } from "@/lib/portfolio/asset-snapshot-service";
import { loadPortfolio } from "@/lib/portfolio/load-portfolio";

const bodySchema = z.object({
  period: z.string().optional(),
});

async function handlePOST(request: Request) {
  let period = "近1年";
  try {
    const body = await request.json();
    const parsed = bodySchema.safeParse(body);
    if (parsed.success && parsed.data.period) period = parsed.data.period;
  } catch {
    /* default period */
  }

  const snap = await loadPortfolio({ force: true, skipSnapshotUpsert: true });
  const navMap = snap.navMap ?? {};
  const hasNav = Object.values(navMap).some((p) => p.length > 0);
  if (!hasNav || snap.errors.length) {
    return jsonError("UPSTREAM_ERROR", "无可用基金净值，无法补历史快照", 502);
  }

  const result = await backfillAssetSnapshots(snap.items, navMap, period);
  return jsonOk(result);
}
export const POST = protect(handlePOST);
