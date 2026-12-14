import type { NavPoint } from "@/types/portfolio";

export const PERIOD_MAP: Record<string, number | null> = {
  近1月: 22,
  近3月: 66,
  近6月: 132,
  近1年: 250,
  近3年: 750,
  成立来: null,
};

export function periodSlice(nav: NavPoint[], periodLabel: string): NavPoint[] {
  if (nav.length === 0) return nav;
  const days = PERIOD_MAP[periodLabel];
  if (days == null) return nav;
  return nav.slice(-days);
}

export function periodReturn(nav: NavPoint[], periodLabel: string): number | null {
  const sliced = periodSlice(nav, periodLabel);
  if (sliced.length < 2) return null;
  const start = sliced[0].nav;
  const end = sliced[sliced.length - 1].nav;
  if (start <= 0) return null;
  return Number(((end / start - 1) * 100).toFixed(2));
}