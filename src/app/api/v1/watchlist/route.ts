import { protect } from "@/lib/api/protect";
import { watchlistSchema } from "@/lib/portfolio/watchlist-schema";
import { jsonError, jsonOk } from "@/lib/api/handler";
import { clearPortfolioCache } from "@/lib/portfolio/load-portfolio";
import { readJson, writeJson } from "@/lib/storage/json-store";
import type { WatchlistItem } from "@/types/portfolio";

async function handleGET() {
  const items = await readJson<WatchlistItem[]>("watchlist.json", []);
  return jsonOk(items);
}

async function handlePUT(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("VALIDATION_ERROR", "Invalid JSON body", 400);
  }

  const parsed = watchlistSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("VALIDATION_ERROR", parsed.error.issues[0]?.message || "自选列表格式错误", 400, parsed.error.flatten());
  }

  await writeJson("watchlist.json", parsed.data);
  await clearPortfolioCache();
  return jsonOk(parsed.data);
}
export const GET = protect(handleGET);

export const PUT = protect(handlePUT);
