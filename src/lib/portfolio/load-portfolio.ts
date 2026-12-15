import { requireUser } from "@/lib/auth/session";
import {
  memoryDeletePrefix,
  memoryGet,
  memorySet,
  CACHE_TTL_MS,
} from "@/lib/cache/memory-cache";
import { readJson } from "@/lib/storage/json-store";
import type { NavPoint, PortfolioSnapshot, WatchlistItem } from "@/types/portfolio";
import { upsertAssetSnapshot } from "./asset-snapshot-service";
import {
  buildPositionRow,
  isManualNav,
  normalizeCode,
  portfolioTotals,
  FUND_LABEL,
  BANK_LABEL,
} from "./fund-data";
import { navFetchLimits, effectiveNavMaxPages } from "@/lib/runtime/worker-env";
import { readFundNavCache, writeFundNavCache } from "./nav-cache-d1";
import { fetchNavHistory } from "./nav-fetcher";
import { periodReturn } from "./period";

function navErrorMessage(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  if (raw.includes("Too many subrequests")) {
    return "Too many subrequests";
  }
  return raw.length > 200 ? `${raw.slice(0, 197)}…` : raw;
}



export async function clearPortfolioCache(): Promise<void> {
  const user = await requireUser();

  memoryDeletePrefix("nav:" + user.id + ":");
}

function navCacheKey(userId: string, code: string, maxPages?: number): string {
  const bucket = Math.floor(Date.now() / CACHE_TTL_MS);
  const suffix = maxPages != null ? `:p${maxPages}` : "";
  return `nav:${userId}:${normalizeCode(code)}:${bucket}${suffix}`;
}

async function getNavForItem(
  userId: string,
  item: WatchlistItem,
  maxPages?: number,force=false,
): Promise<NavPoint[]> {
  if (isManualNav(item)) return [];
  const key = navCacheKey(userId, item.code, maxPages);
  const hit = memoryGet<NavPoint[]>(key);
  if (hit?.length) return hit;
  const fullKey = navCacheKey(userId, item.code);
  const fullHit = memoryGet<NavPoint[]>(fullKey);
  if (fullHit?.length && maxPages != null) return fullHit;

  const cached = force?undefined:await readFundNavCache(item.code);
  if (cached?.length) {
    memorySet(key, cached, CACHE_TTL_MS);
    if (maxPages == null) memorySet(fullKey, cached, CACHE_TTL_MS);
    return cached;
  }

  const { pageConcurrency } = navFetchLimits();
  const cappedPages = effectiveNavMaxPages(maxPages);
  const points = await fetchNavHistory(
    item.code,
    { cost_nav: item.cost_nav, fixed_nav: item.fixed_nav },
    cappedPages != null || pageConcurrency !== 4
      ? { maxPages: cappedPages, pageConcurrency }
      : undefined,
  );
  if (points.length > 0) {
    memorySet(key, points, CACHE_TTL_MS);
    if (maxPages == null) memorySet(fullKey, points, CACHE_TTL_MS);
    await writeFundNavCache(item.code, points);
  }
  return points;
}

function enrichRow(row: ReturnType<typeof buildPositionRow>, nav: NavPoint[]) {
  if (nav.length === 0) return row;
  return {
    ...row,
    近1月: periodReturn(nav, "近1月"),
    近3月: periodReturn(nav, "近3月"),
    近1年: periodReturn(nav, "近1年"),
    净值日期: nav[nav.length - 1]?.date ?? null,
  };
}

export async function getPortfolioForContext(): Promise<PortfolioSnapshot> {
  return loadPortfolio({ skipSnapshotUpsert: true, navMaxPages: 13 });
}

export async function loadPortfolio(options?: {
  force?: boolean;
  skipSnapshotUpsert?: boolean;
  /** Lighter NAV fetch (e.g. AI context); skips writing portfolio snapshot cache */
  navMaxPages?: number;
}): Promise<PortfolioSnapshot> {
  const light = options?.navMaxPages != null;
  const {id:userId} = await requireUser();
  if (options?.force) memoryDeletePrefix("nav:" + userId + ":");

  const items = await readJson<WatchlistItem[]>("watchlist.json", []);
  const navMap: Record<string, NavPoint[]> = {};
  const errors: string[] = [];

  const fundItems = items.filter((i) => i.shares>0&&!isManualNav(i));
  const { fundConcurrency } = navFetchLimits();
  await mapPool(fundItems, fundConcurrency, async (item) => {
    const code = normalizeCode(item.code);
    try {
      navMap[code] = await getNavForItem(userId, item, options?.navMaxPages,options?.force);
    } catch (e) {
      errors.push(`${code}: ${navErrorMessage(e)}`);
      navMap[code] = [];
    }
  });

  for(const item of items.filter(i=>!i.shares&&!isManualNav(i))) navMap[item.code]=await readFundNavCache(item.code,true)??[];
  const rows = items.map((item) => {
    const code = normalizeCode(item.code);
    const nav = isManualNav(item) ? [] : (navMap[code] ?? []);
    const base = buildPositionRow(item, nav);
    return enrichRow(base, nav) as PortfolioSnapshot["rows"][number];
  });

  const fundRows = rows.filter((r) => r.类目 === FUND_LABEL);
  const bankRows = rows.filter((r) => r.类目 === BANK_LABEL);

  const snapshot: PortfolioSnapshot = {
    items,
    rows,
    fundRows,
    bankRows,
    totals: portfolioTotals(rows),
    fundTotals: portfolioTotals(fundRows),
    bankTotals: portfolioTotals(bankRows),
    navMap,
    errors,
    loadedAt: Date.now(),
  };

  if (!options?.skipSnapshotUpsert && !light && errors.length === 0 && rows.every((row) => row.市值 != null)) {
    await upsertAssetSnapshot({
      total_market: snapshot.totals.总市值,
      total_cost: snapshot.totals.总成本,
      total_pnl: snapshot.totals.浮动盈亏,
      fund_market: snapshot.fundTotals.总市值,
      bank_market: snapshot.bankTotals.总市值,
    });
  }

  return snapshot;
}

async function mapPool<T>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<void>,
): Promise<void> {
  let idx = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++;
      await fn(items[i]);
    }
  });
  await Promise.all(workers);
}