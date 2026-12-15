import {database} from "@/lib/storage/database";
import {requireUser} from "@/lib/auth/session";
import { readJson, updateJson } from "@/lib/storage/json-store";
import type { NavPoint, WatchlistItem } from "@/types/portfolio";
import { isManualNav, normalizeCode } from "./fund-data";
import { periodSlice } from "./period";

export interface AssetSnapshotRow {
  date: string;
  total_market: number;
  total_cost: number;
  total_pnl: number;
  fund_market: number;
  bank_market: number;
  source?: "live" | "estimated";
}

function toFloat(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export async function loadAssetSnapshots(): Promise<AssetSnapshotRow[]> {
  const rows = await readJson<AssetSnapshotRow[]>("asset_snapshots.json", []);
  const closed=await database().prepare("SELECT content FROM closing_values WHERE user_id=? AND content!='null'").bind((await requireUser()).id).all<{content:string}>();
  const combined=new Map(rows.map(s=>[s.date,s]));
  for(const row of closed.results){const s=JSON.parse(row.content) as AssetSnapshotRow;if(combined.get(s.date)?.source!=='live')combined.set(s.date,s)}
  return [...combined.values()]
    .filter((r) => r?.date)
    .map((r) => ({
      date: r.date,
      total_market: round2(r.total_market),
      total_cost: round2(r.total_cost),
      total_pnl: round2(r.total_pnl),
      fund_market: round2(r.fund_market),
      bank_market: round2(r.bank_market),
      source: r.source,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function upsertAssetSnapshot(input: {
  total_market: number | null;
  total_cost: number | null;
  total_pnl: number | null;
  fund_market: number | null;
  bank_market: number | null;
  snapshotDate?: string;
}): Promise<void> {
  const day = input.snapshotDate ?? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(new Date());
  if (input.total_market == null || input.total_cost == null || input.total_pnl == null) return;
  const payload: AssetSnapshotRow = {
    date: day,
    total_market: round2(toFloat(input.total_market)),
    total_cost: round2(toFloat(input.total_cost)),
    total_pnl: round2(toFloat(input.total_pnl)),
    fund_market: round2(toFloat(input.fund_market)),
    bank_market: round2(toFloat(input.bank_market)),
    source: "live",
  };
  await updateJson<AssetSnapshotRow[]>("asset_snapshots.json", [], (rows) => {
    const idx = rows.findIndex((r) => r.date === day);
    if (idx >= 0) rows[idx] = payload;
    else rows.push(payload);
    return rows.sort((a, b) => a.date.localeCompare(b.date));
  });
}

export async function backfillAssetSnapshots(
  items: WatchlistItem[],
  navMap: Record<string, NavPoint[]>,
  period: string = "近1年",
): Promise<{ days: number; from: string | null; to: string | null }> {
  let fixedFunds = 0;
  let bankMarket = 0;
  let totalCost = 0;
  const fundSeries: Array<Map<string, number>> = [];

  for (const item of items) {
    const code = normalizeCode(item.code);
    const shares = toFloat(item.shares);
    if(!shares)continue;
    const costNav = toFloat(item.cost_nav);
    totalCost += shares * costNav;

    if (isManualNav(item)) {
      const nav = toFloat(item.fixed_nav ?? costNav);
      if (item.kind === "bank_wm") bankMarket += shares * nav;
      else fixedFunds += shares * nav;
      continue;
    }

    const nav = navMap[code] ?? [];
    const sliced = periodSlice(nav, period);
    if (sliced.length === 0) throw new Error("部分基金缺少历史净值，无法生成完整快照");
    const byDate = new Map<string, number>();
    for (const p of sliced) {
      byDate.set(p.date, p.nav * shares);
    }
    fundSeries.push(byDate);
  }

  if (fundSeries.length === 0 && bankMarket <= 0) {
    return { days: 0, from: null, to: null };
  }

  const allDates = new Set<string>();
  for (const m of fundSeries) {
    for (const d of m.keys()) allDates.add(d);
  }
  const dates = [...allDates].sort();

  const estimated: AssetSnapshotRow[] = [];
  const lastFundBySeries = fundSeries.map(() => Number.NaN);

  for (const date of dates) {
    if (fundSeries.some((series, i) => !series.has(date) && Number.isNaN(lastFundBySeries[i]))) continue;
    let fundVal = fixedFunds;
    fundSeries.forEach((m, i) => {
      const v = m.get(date);
      if (v != null) lastFundBySeries[i] = v;
      fundVal += lastFundBySeries[i];
    });
    const fund = round2(fundVal);
    const bank = round2(bankMarket);
    const total = round2(fund + bank);
    const cost = round2(totalCost);
    estimated.push({
      date,
      total_market: total,
      total_cost: cost,
      total_pnl: round2(total - cost),
      fund_market: fund,
      bank_market: bank,
      source: "estimated",
    });
  }

  await updateJson<AssetSnapshotRow[]>("asset_snapshots.json", [], (existingRows) => {
    const merged = new Map(estimated.map((row) => [row.date, row]));
    for (const row of existingRows) {
      if (row.source === "live" || !merged.has(row.date)) merged.set(row.date, row);
    }
    return [...merged.values()].sort((a, b) => a.date.localeCompare(b.date));
  });

  return {
    days: estimated.length,
    from: estimated[0]?.date ?? null,
    to: estimated[estimated.length - 1]?.date ?? null,
  };
}

export function latestChangeSummary(rows: AssetSnapshotRow[]) {
  if (rows.length === 0) {
    return {
      latest_date: null as string | null,
      daily_change: null as number | null,
      daily_change_pct: null as number | null,
    };
  }
  const latest = rows[rows.length - 1];
  const prev = rows.length > 1 ? rows[rows.length - 2] : undefined;
  const dailyChange =
    prev != null ? round2(latest.total_market - prev.total_market) : null;
  const dailyChangePct =
    prev != null && prev.total_market > 0
      ? round2(((latest.total_market - prev.total_market) / prev.total_market) * 100)
      : null;
  return {
    latest_date: latest.date,
    previous_date: prev?.date??null,
    daily_change: dailyChange,
    daily_change_pct: dailyChangePct,
  };
}

export function dailySnapshotRows(rows: AssetSnapshotRow[], limit = 30) {
  const tail = rows.slice(-limit);
  return tail
    .map((row, i, arr) => {
      const prev = i > 0 ? arr[i - 1] : rows[rows.indexOf(row) - 1];
      const dailyChange =
        prev != null ? round2(row.total_market - prev.total_market) : null;
      const dailyChangePct =
        prev != null && prev.total_market > 0
          ? round2(((row.total_market - prev.total_market) / prev.total_market) * 100)
          : null;
      return {
        日期: row.date,
        总资产: row.total_market,
        上次日期:prev?.date??null,
        较上次记录: dailyChange,
        "较上次记录%": dailyChangePct,
        基金市值: row.fund_market,
        理财市值: row.bank_market,
      };
    })
    .reverse();
}