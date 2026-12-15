import { shift } from "./ledger";
export type Day = {
  start: string;
  a: number | null;
  b: number | null;
  pnl: number | null;
  net: number;
  delta: number | null;
};
// Only report a conventional cash flow with one sign change and a bracketed root.
function xirr(flows: number[]) {
  const values = flows.filter(Boolean);
  if (
    values.length < 2 ||
    values[0] >= 0 ||
    values.at(-1)! <= 0 ||
    values.some((v, i) => v < 0 && values[i - 1] > 0)
  )
    return null;
  const npv = (x: number) =>
    flows.reduce((n, v, i) => n + v * Math.exp((-x * i) / 365), 0);
  let lo = -20,
    hi = 20;
  if (npv(lo) < 0 || npv(hi) > 0) return null;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (npv(mid) > 0) lo = mid;
    else hi = mid;
  }
  return Math.expm1((lo + hi) / 2);
}
export function metrics(days: Day[]) {
  const unavailable = { rate: null, drop: null, irr: null, curve: [] };
  if (!days.length || days.some((d) => d.delta !== 0 || d.pnl === null || !d.a))
    return unavailable;
  let multiple = 1,
    peak = 1,
    drop = 0;
  const curve = [{ date: shift(days[0].start, -1), 累计收益率: 0 }];
  const flows = [-days[0].a!];
  for (const d of days) {
    multiple *= 1 + d.pnl! / d.a!;
    if (multiple < 0 || !Number.isFinite(multiple)) return unavailable;
    peak = Math.max(peak, multiple);
    drop = Math.min(drop, multiple / peak - 1);
    flows.push(-d.net);
    curve.push({
      date: d.start,
      累计收益率: Number(((multiple - 1) * 100).toFixed(4)),
    });
  }
  flows[flows.length - 1] += days.at(-1)!.b!;
  return { rate: multiple - 1, drop, irr: xirr(flows), curve };
}
