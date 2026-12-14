import { protect } from "@/lib/api/protect";
import { clearPortfolioCache, loadPortfolio } from "@/lib/portfolio/load-portfolio";
import { jsonOk } from "@/lib/api/handler";

async function handlePOST() {
  await clearPortfolioCache();
  const snap = await loadPortfolio({ force: true });
  return jsonOk(snap);
}
export const POST = protect(handlePOST);
