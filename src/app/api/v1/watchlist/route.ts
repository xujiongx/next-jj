import { z } from "zod";
import { day } from "@/lib/market/model";
import { readBook, commit } from "@/lib/portfolio/book-store";
import {
  active,
  opening,
  replay,
  matches,
  type EventRow,
} from "@/lib/portfolio/ledger";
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
  if (new URL(request.url).searchParams.has("ledger"))
    return jsonOk(await readBook(id));
  const account = await current(id);
  if (!new URL(request.url).searchParams.has("details"))
    return jsonOk(account.items);
  const history = await database()
    .prepare(
      "SELECT content FROM documents WHERE user_id=? AND name GLOB 'trade:*' AND json_extract(content,'$.version') NOT IN (SELECT json_extract(content,'$.target') FROM documents WHERE user_id=? AND name GLOB 'ledger:*' AND json_extract(content,'$.side')='reverse') ORDER BY name DESC LIMIT 10",
    )
    .bind(id, id)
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
  if (version) {
    const old = await current(id);
    if (old.version !== version) return conflict();
    if (
      !matches(old.items, parsed.data) ||
      old.items.some(
        (i) =>
          i.fixed_nav !== parsed.data.find((j) => j.code === i.code)?.fixed_nav,
      )
    ) {
      return (await commit(id, parsed.data, {
        side: "adjust",
        date: day(Date.now()),
        version,
        items: parsed.data,
        before: old.items,
      }))
        ? jsonOk(parsed.data)
        : conflict();
    }
  }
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
const header = {
  date: z.iso.date().refine((d) => d <= day(Date.now())),
  version: z.int().positive(),
};
const command = z.union([
  tradeSchema,
  z.object({ ...header, side: z.literal("opening"), items: watchlistSchema }),
  z.object({
    ...header,
    side: z.literal("reverse"),
    target: z.int().positive(),
  }),
  z.object({
    ...header,
    side: z.enum(["dividend", "reinvest", "fee", "nav"]),
    code: z.string(),
    value: z.number().positive().max(1e12),
    nav: z.number().positive().max(1e9),
  }),
]);
export const POST = protect(async (request: Request) => {
  const parsed = command.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return jsonError("VALIDATION_ERROR", "请检查日期、成交净值、金额和份额");
  const t = parsed.data;
  const { id } = await requireUser();
  const { items, version, events } = await readBook(id);
  if (version !== t.version) return conflict();
  const base = opening(events);
  const adjusted =
    base && events.some((e) => e.side === "adjust" && e.version > base.version);
  let event: EventRow;
  try {
    if (t.side === "opening") {
      if (t.items.some((i) => i.shares && !i.fixed_nav))
        throw Error("请补全期初持仓的净值");
      event = t;
      if (!matches(items, replay(event, events).items))
        throw Error("按期初重算的份额或成本与当前持仓不符，请核对流水");
    } else {
      if (t.side === "reverse") {
        const original = active(events).find((e) => e.version === t.target);
        if (
          !original ||
          !("code" in original) ||
          !base ||
          original.date <= base.date ||
          adjusted
        )
          throw Error("只能冲正当前期初之后的有效记录");
        event = t;
      } else {
        const item = items.find((i) => i.code === t.code);
        if (!item) return conflict();
        if (base && !adjusted && t.date <= base.date)
          throw Error("确认日必须晚于期初收盘日");
        if ("unit" in t) {
          const entry = calculate(item, t);
          if (typeof entry === "string") throw Error(entry);
          event = entry;
          if (!base || adjusted) {
            item.shares = entry.balance;
            item.cost_nav = entry.cost;
          }
        } else {
          if (!base || adjusted) throw Error("请先核对期初");
          if (t.side !== "nav" && Number(t.value.toFixed(2)) !== t.value)
            throw Error("金额最多两位小数");
          event = { ...t, name: item.name };
        }
      }
      if (base && !adjusted && base.side === "opening") {
        const result = replay(base, [...events, event]);
        event = result.rows.find((r) => r.version === version) ?? event;
        for (const item of items) {
          const balance = result.items.find((i) => i.code === item.code)!;
          item.shares = balance.shares;
          item.cost_nav = balance.cost_nav;
          if (item.fixed_nav || item.kind === "bank_wm") {
            const last = result.rows
              .filter((r) => r.side === "nav" && r.code === item.code)
              .at(-1);
            if (last?.side === "nav") {
              item.fixed_nav = last.nav;
              item.nav_updated_at = last.date;
            } else if (
              t.side === "reverse" &&
              events.some(
                (e) =>
                  e.version === t.target &&
                  e.side === "nav" &&
                  e.code === item.code,
              )
            ) {
              item.fixed_nav = balance.fixed_nav;
              item.nav_updated_at = base.date;
            }
          }
        }
      }
    }
  } catch (e) {
    return jsonError(
      "VALIDATION_ERROR",
      e instanceof Error ? e.message : "账目无法核对",
    );
  }
  return (await commit(id, items, event)) ? jsonOk(event) : conflict();
});
