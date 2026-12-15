import { protect } from "@/lib/api/protect";
import { watchlistSchema } from "@/lib/portfolio/watchlist-schema";
import { jsonError, jsonOk } from "@/lib/api/handler";
import { requireUser } from "@/lib/auth/session";
import { database } from "@/lib/storage/database";
import { calculate, tradeSchema } from "@/lib/portfolio/trade";
import type { WatchlistItem } from "@/types/portfolio";

async function current(id: string) {
  const row = await database()
    .prepare(
      "SELECT content,version FROM documents WHERE user_id=? AND name='watchlist.json'",
    )
    .bind(id)
    .first<{ content: string; version: number }>();
  return {
    items: (row ? JSON.parse(row.content) : []) as WatchlistItem[],
    version: row?.version ?? 0,
  };
}
function conflict() {
  return jsonError(
    "VALIDATION_ERROR",
    "持仓已变化，请刷新并核对最近交易后再操作",
    409,
  );
}
export const GET = protect(async (request: Request) => {
  const { id } = await requireUser();
  const account = await current(id);
  if (!new URL(request.url).searchParams.has("details"))
    return jsonOk(account.items);
  const history = await database()
    .prepare(
      "SELECT content FROM documents WHERE user_id=? AND name GLOB 'trade:*' ORDER BY name DESC LIMIT 10",
    )
    .bind(id)
    .all<{ content: string }>();
  return jsonOk({
    ...account,
    recent: history.results.map((row) => JSON.parse(row.content)),
  });
});
export const PUT = protect(async (request: Request) => {
  const body = await request.json().catch(() => null);
  const parsed = watchlistSchema.safeParse(body);
  if (!parsed.success)
    return jsonError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "自选列表格式错误",
    );
  const { id } = await requireUser();
  const version = Number(request.headers.get("x-watchlist-version") ?? 0);
  const db = database();
  const sql =
    version === 0
      ? "INSERT OR IGNORE INTO documents(content,user_id,name) VALUES(?,?,'watchlist.json')"
      : "UPDATE documents SET content=?,version=version+1 WHERE user_id=? AND name='watchlist.json' AND version=?";
  const result = await db
    .prepare(sql)
    .bind(JSON.stringify(parsed.data), id, ...(version === 0 ? [] : [version]))
    .run();
  return result.meta.changes ? jsonOk(parsed.data) : conflict();
});
export const POST = protect(async (request: Request) => {
  const parsed = tradeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return jsonError("VALIDATION_ERROR", "请检查成交日期、净值、数量和手续费");
  const trade = parsed.data;
  const { id } = await requireUser();
  const { items, version } = await current(id);
  const item = items.find((i) => i.code === trade.code);
  if (!item || version !== trade.version) return conflict();
  const entry = calculate(item, trade);
  if (typeof entry === "string") return jsonError("VALIDATION_ERROR", entry);
  item.shares = entry.balance;
  item.cost_nav = entry.cost;
  const db = database();
  // Both writes run in one transaction against the same watchlist revision.
  const [, saved] = await db.batch([
    db
      .prepare(
        "INSERT INTO documents(user_id,name,content) SELECT user_id,?,? FROM documents WHERE user_id=? AND name='watchlist.json' AND version=?",
      )
      .bind(
        "trade:" + String(version).padStart(16, "0"),
        JSON.stringify(entry),
        id,
        version,
      ),
    db
      .prepare(
        "UPDATE documents SET content=?,version=version+1 WHERE user_id=? AND name='watchlist.json' AND version=?",
      )
      .bind(JSON.stringify(items), id, version),
  ]);
  return saved.meta.changes ? jsonOk(entry) : conflict();
});
