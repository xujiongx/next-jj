import type { NavPoint } from "@/types/portfolio";

export function periodStart(date: string, label: string) {
  const months: Record<string, number> = {
    近1月: 1,
    近3月: 3,
    近6月: 6,
    近1年: 12,
    近3年: 36,
  };
  if (!months[label]) return date;
  const anchor = new Date(date),
    n = anchor.getUTCDate();
  anchor.setUTCDate(1);
  anchor.setUTCMonth(anchor.getUTCMonth() - months[label] + 1);
  anchor.setUTCDate(0);
  anchor.setUTCDate(Math.min(n, anchor.getUTCDate()));
  return anchor.toISOString().slice(0, 10);
}
export function periodSlice(nav: NavPoint[], label: string) {
  const end = nav.at(-1)?.date;
  if (!end) return [];
  const start = periodStart(end, label);
  return start === end ? nav : nav.filter((p) => p.date >= start);
}
export function periodReturn(
  nav: NavPoint[],
  periodLabel: string,
): number | null {
  const sliced = periodSlice(nav, periodLabel);
  if (sliced.length < 2) return null;
  const target = periodStart(sliced[sliced.length - 1].date, periodLabel);
  if (Date.parse(sliced[0].date) - Date.parse(target) > 7 * 86400000)
    return null;
  const start = sliced[0].nav;
  const end = sliced[sliced.length - 1].nav;
  if (start <= 0) return null;
  return Number(((end / start - 1) * 100).toFixed(2));
}
