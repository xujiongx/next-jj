import { protect } from "@/lib/api/protect";
import { jsonOk, jsonError } from "@/lib/api/handler";
import { getBoard } from "@/lib/market/quotes";
import { memoryGet, memorySet } from "@/lib/cache/memory-cache";
import type { Board } from "@/lib/market/model";
export const GET = protect(async () => {
  const key = "market:v1";
  const cached = memoryGet<Board>(key);
  if (cached) return jsonOk(cached, { cached: true });
  const board = await getBoard();
  if (!Object.keys(board.quotes).length)
    return jsonError("UPSTREAM_ERROR", "行情暂不可用", 503);
  memorySet(key, board, 20000);
  return jsonOk(board);
});
