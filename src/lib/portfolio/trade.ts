import { z } from "zod";
import type { WatchlistItem } from "@/types/portfolio";
import { day } from "../market/model";

export const tradeSchema = z.object({
  code: z.string().min(1).max(40),
  version: z.int().positive(),
  side: z.enum(["buy", "sell"]),
  unit: z.enum(["amount", "shares"]),
  value: z.number().positive().max(1e12),
  nav: z.number().positive().max(1e9),
  fee: z.number().nonnegative().max(1e12),
  date: z.iso.date().refine((d) => d <= day(Date.now())),
});
export type Trade = z.infer<typeof tradeSchema>;
export type Entry = Trade & {
  name: string;
  quantity: number;
  cash: number;
  profit: number | null;
  balance: number;
  cost: number;
};
export type Account = {
  items: WatchlistItem[];
  version: number;
  recent: Entry[];
};

function round(n: number, places: number) {
  const scale = 10 ** places;
  return (
    (Math.sign(n) *
      Math.round((Math.abs(n) + Number.EPSILON * Math.abs(n)) * scale)) /
    scale
  );
}

export function calculate(item: WatchlistItem, t: Trade): Entry | string {
  const buy = t.side === "buy",
    money = t.unit === "amount";
  if (!buy && money) return "卖出请填写份额";
  if (round(t.fee, 2) !== t.fee || (money && round(t.value, 2) !== t.value))
    return "金额和手续费最多保留两位小数";
  if (money && t.value <= t.fee) return "买入总额须大于手续费";
  const quantity = money ? round((t.value - t.fee) / t.nav, 4) : t.value;
  if (!buy && quantity > item.shares) return "卖出份额超过当前持仓";
  const full = !buy && quantity === item.shares;
  if (!quantity || (!full && round(quantity, 8) !== quantity))
    return "请检查成交份额，最多支持 8 位小数";
  const gross = round(quantity * t.nav, 2);
  const cash = money ? t.value : round(gross + (buy ? t.fee : -t.fee), 2);
  if (cash <= 0 || (!money && !gross) || cash > 1e12)
    return "请检查成交金额与手续费，实付或到账须大于零";
  const balance = round(item.shares + (buy ? quantity : -quantity), 10);
  const cost = buy
    ? round((item.shares * item.cost_nav + cash) / balance, 10)
    : item.cost_nav;
  if (
    balance > 1e12 ||
    (!full && balance <= 0) ||
    balance === item.shares ||
    cost <= 0 ||
    cost > 1e9
  )
    return "交易后份额或成本超出支持范围";
  return {
    ...t,
    name: item.name,
    quantity,
    cash,
    balance,
    cost,
    profit: buy ? null : round(cash - quantity * item.cost_nav, 2),
  };
}
