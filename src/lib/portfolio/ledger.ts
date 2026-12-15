import type { WatchlistItem, NavPoint } from "@/types/portfolio";
import { calculate, type Entry } from "./trade";
export type EventRow = (
  | Entry
  | {
      side: "dividend" | "fee" | "reinvest" | "nav";
      code: string;
      name: string;
      value: number;
      nav: number;
      quantity?: number;
    }
  | {
      side: "opening" | "adjust";
      items: WatchlistItem[];
      before?: WatchlistItem[];
    }
  | { side: "reverse"; target: number }
) & { version: number; date: string; recorded?: number };
export type Book = {
  items: WatchlistItem[];
  version: number;
  events: EventRow[];
};
export const labels = {
  buy: "买入",
  sell: "卖出",
  dividend: "现金分红 / 付息",
  fee: "独立费用",
  reinvest: "红利再投",
  nav: "手动净值",
  opening: "期初核对",
  adjust: "持仓调整",
  reverse: "冲正",
};
export const cents = (v: number) =>
  Math.round((v + Number.EPSILON * v) * 100) / 100;
export function active(events: EventRow[]) {
  const removed = new Set(
    events.flatMap((e) => (e.side === "reverse" ? [e.target] : [])),
  );
  return events
    .filter((e) => e.side !== "reverse" && !removed.has(e.version))
    .sort((a, b) => a.date.localeCompare(b.date) || a.version - b.version);
}
export function opening(events: EventRow[]) {
  return events
    .filter((e) => e.side === "opening")
    .sort((a, b) => b.version - a.version)[0];
}
export function applyEvent(items: WatchlistItem[], e: EventRow): EventRow {
  if (!("code" in e)) return e;
  const item = items.find((i) => i.code === e.code);
  if (!item) throw Error(e.date + " 找不到产品 " + e.code + "，请核对期初持仓");
  if (e.side === "nav" || e.side === "fee" || e.side === "dividend") return e;
  const result = calculate(
    item,
    e.side === "reinvest"
      ? { ...e, side: "buy", unit: "amount", fee: 0 }
      : (e as Entry),
  );
  if (typeof result === "string")
    throw Error(e.date + " " + item.name + " · " + result);
  item.shares = result.balance;
  item.cost_nav = result.cost;
  return e.side === "reinvest"
    ? { ...e, quantity: result.quantity }
    : { ...e, ...result };
}
export function replay(base: EventRow, events: EventRow[]) {
  if (base.side !== "opening") throw Error("请先确认期初");
  const items = base.items.map((i) => ({ ...i }));
  const rows: EventRow[] = [];
  for (const e of active(events)) {
    if (e.side === "adjust" && e.version > base.version)
      throw Error("持仓有手动调整，请重新核对期初");
    if (e.date <= base.date || !("code" in e)) continue;
    rows.push(applyEvent(items, e));
  }
  return { items, rows };
}
export function matches(a: WatchlistItem[], b: WatchlistItem[]) {
  return (
    a.length === b.length &&
    a.every((i) =>
      b.some(
        (j) =>
          i.code === j.code &&
          i.kind === j.kind &&
          i.shares === j.shares &&
          Math.abs(i.cost_nav - j.cost_nav) < 1e-9,
      ),
    )
  );
}
export function shift(date: string, days: number) {
  return new Date(Date.parse(date) + days * 86400000)
    .toISOString()
    .slice(0, 10);
}
function flows(rows: EventRow[]) {
  let buy = 0,
    sell = 0,
    dividend = 0,
    fee = 0,
    realized = 0;
  for (const e of rows) {
    if (e.side === "buy") buy += e.cash;
    if (e.side === "sell") {
      sell += e.cash;
      realized += e.profit ?? 0;
    }
    if (e.side === "reinvest") {
      buy += e.value;
      dividend += e.value;
    }
    if (e.side === "dividend") dividend += e.value;
    if (e.side === "fee") fee += e.value;
  }
  return {
    buy,
    sell,
    dividend,
    fee,
    realized,
    net: cents(buy - sell - dividend + fee),
  };
}
export function report(
  events: EventRow[],
  navMap: Record<string, NavPoint[]>,
  from: string,
  to: string,
) {
  const base = opening(events);
  if (!base || base.side !== "opening")
    return { error: "请先核对期初，历史快照不计入个人收益" } as const;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(from) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(to) ||
    from > to ||
    from <= base.date
  )
    return {
      error: "历史不完整，请选择 " + base.date + " 之后的有效区间",
    } as const;
  if (
    events.some(
      (e) => e.side === "adjust" && e.version > base.version && e.date <= to,
    )
  )
    return { error: "存在未核对的持仓调整，请重新确认期初" } as const;
  if (Date.parse(to) - Date.parse(from) > 366 * 86400000)
    return { error: "单次最多查看 367 天" } as const;
  const items = base.items.map((i) => ({ ...i }));
  const prices = new Map(
    items.map((i) => [
      i.code,
      new Map((navMap[i.code] ?? []).map((p) => [p.date, p.nav])).set(
        base.date,
        i.fixed_nav!,
      ),
    ]),
  );
  // Only carry a Friday close across a weekend when the fund has no dated observation.
  for (const i of items) {
    const series = prices.get(i.code)!;
    if (!navMap[i.code]?.length || i.kind === "bank_wm") continue;
    for (let d = shift(from, -1); d <= to; d = shift(d, 1)) {
      const week = new Date(d).getUTCDay();
      const friday = series.get(shift(d, week === 6 ? -1 : -2));
      if ((week === 0 || week === 6) && friday && !series.has(d))
        series.set(d, friday);
    }
  }
  const byDate = new Map<string, EventRow[]>();
  for (const e of active(events)) {
    if (!("code" in e) || e.date <= base.date || e.date > to) continue;
    if (e.side === "nav") prices.get(e.code)?.set(e.date, e.nav);
    if (e.date < from) {
      applyEvent(items, e);
      continue;
    }
    const list = byDate.get(e.date) ?? [];
    list.push(e);
    byDate.set(e.date, list);
  }
  function value(i: WatchlistItem, date: string) {
    if (!i.shares) return 0;
    const nav = prices.get(i.code)?.get(date);
    return nav ? cents(i.shares * nav) : null;
  }
  function period(
    start: string,
    end: string,
    before: WatchlistItem[],
    rows: EventRow[],
  ) {
    const parts = items.map((i, k) => {
      const a = value(before[k], shift(start, -1)),
        b = value(i, end),
        f = flows(rows.filter((e) => "code" in e && e.code === i.code));
      return {
        name: i.name,
        code: i.code,
        a,
        b,
        ...f,
        pnl: a === null || b === null ? null : cents(b - a - f.net),
        costStart: before[k].shares * before[k].cost_nav,
        costEnd: i.shares * i.cost_nav,
      };
    });
    const missing = parts.filter((p) => p.pnl === null).map((p) => p.code);
    const sum = (key: "a" | "b" | "costStart" | "costEnd") =>
      cents(parts.reduce((n, p) => n + (p[key] ?? 0), 0));
    const a = sum("a"),
      b = sum("b"),
      f = flows(rows),
      pnl = missing.length ? null : cents(b - a - f.net);
    const check = cents(
      f.realized +
        b -
        sum("costEnd") -
        a +
        sum("costStart") +
        f.dividend -
        f.fee,
    );
    return {
      start,
      end,
      a: parts.some((p) => p.a === null) ? null : a,
      b: parts.some((p) => p.b === null) ? null : b,
      ...f,
      missing,
      pnl,
      delta: pnl === null ? null : cents(pnl - check),
      parts: parts.sort((x, y) => Math.abs(y.pnl ?? 0) - Math.abs(x.pnl ?? 0)),
      rows,
    };
  }
  const first = items.map((i) => ({ ...i }));
  const days = [];
  const all: EventRow[] = [];
  for (let d = from; d <= to; d = shift(d, 1)) {
    const before = items.map((i) => ({ ...i }));
    const rows = (byDate.get(d) ?? []).map((e) => applyEvent(items, e));
    all.push(...rows);
    const weekend = [0, 6].includes(new Date(d).getUTCDay());
    days.push({
      ...period(d, d, before, rows),
      closed:
        weekend &&
        !rows.length &&
        items.every(
          (i) =>
            !i.shares ||
            (navMap[i.code]?.length &&
              !navMap[i.code].some((p) => p.date === d)),
        ),
    });
  }
  return { days, total: period(from, to, first, all) };
}
