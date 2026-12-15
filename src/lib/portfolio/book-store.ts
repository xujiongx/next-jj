import { database } from "@/lib/storage/database";
import { type EventRow, type Book } from "./ledger";
import type { WatchlistItem } from "@/types/portfolio";
export async function readBook(id: string): Promise<Book> {
  const db = database();
  const [account, rows] = await db.batch<{ content: string; version: number }>([
    db
      .prepare(
        "SELECT content,version FROM documents WHERE user_id=? AND name='watchlist.json'",
      )
      .bind(id),
    db
      .prepare(
        "SELECT content FROM documents WHERE user_id=? AND (name GLOB 'trade:*' OR name GLOB 'ledger:*')",
      )
      .bind(id),
  ]);
  const row = account.results[0];
  return {
    items: row ? JSON.parse(row.content) : [],
    version: row?.version ?? 0,
    events: rows.results
      .map((r) => JSON.parse(r.content) as EventRow)
      .sort((a, b) => b.version - a.version),
  };
}
export async function commit(
  id: string,
  items: WatchlistItem[],
  event: EventRow,
) {
  const db = database();
  const { version } = event;
  const name =
    (event.side === "buy" || event.side === "sell" ? "trade:" : "ledger:") +
    String(version).padStart(16, "0");
  const [, saved] = await db.batch([
    db
      .prepare(
        "INSERT INTO documents(user_id,name,content) SELECT user_id,?,? FROM documents WHERE user_id=? AND name='watchlist.json' AND version=?",
      )
      .bind(
        name,
        JSON.stringify({ ...event, recorded: Date.now() }),
        id,
        version,
      ),
    db
      .prepare(
        "UPDATE documents SET content=?,version=version+1 WHERE user_id=? AND name='watchlist.json' AND version=?",
      )
      .bind(JSON.stringify(items), id, version),
  ]);
  return !!saved.meta.changes;
}
