import { protect } from "@/lib/api/protect";
import { jsonOk } from "@/lib/api/handler";
import { loadPortfolio } from "@/lib/portfolio/load-portfolio";
import { CACHE_TTL_MS } from "@/lib/cache/memory-cache";

async function handleGET(request: Request) {
  const force = new URL(request.url).searchParams.get("force") === "1";
  const snap = await loadPortfolio({ force });
  return jsonOk(snap, {
    cached: !force,
    ttlSec: Math.floor(CACHE_TTL_MS / 1000),
  });
}
export const GET = protect(handleGET);
