import type { NavPoint } from "@/types/portfolio";
import { effectiveNavMaxPages } from "@/lib/runtime/worker-env";
import { normalizeCode } from "./fund-data";

const EASTMONEY_REFERER = "https://fundf10.eastmoney.com/";
/** API 每页最多约 20 条；过大的 pageSize 会返回空列表 */
const PAGE_SIZE = 20;
const MAX_PAGES = 14;

export type NavSource = "eastmoney" | "sidecar" | "demo";

function navSource(): NavSource {
  const raw = process.env.FUND_NAV_SOURCE?.toLowerCase();
  if (raw === "demo") return "demo";
  if (process.env.FUND_DATA_URL) return "sidecar";
  return raw === "sidecar" ? "sidecar" : "eastmoney";
}

interface EastMoneyResponse {
  TotalCount?: number;
  ErrCode?: number;
  ErrMsg?: string;
  Data?: {
    LSJZList?: Array<{
      FSRQ?: string;
      DWJZ?: string;
      JZZZL?: string;
    }>;
  };
}

async function fetchEastMoneyPage(
  code: string,
  pageIndex: number,
): Promise<{ rows: NavPoint[]; total: number }> {
  const fundCode = code.replace(/\D/g, "").padStart(6, "0").slice(-6);
  const url = new URL("https://api.fund.eastmoney.com/f10/lsjz");
  url.searchParams.set("fundCode", fundCode);
  url.searchParams.set("pageIndex", String(pageIndex));
  url.searchParams.set("pageSize", String(PAGE_SIZE));
  url.searchParams.set("startDate", "");
  url.searchParams.set("endDate", "");

  const res = await fetch(url, {
    headers: { Referer: EASTMONEY_REFERER },
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    throw new Error(`EastMoney HTTP ${res.status}`);
  }
  const json = (await res.json()) as EastMoneyResponse;
  if (json.ErrCode != null && json.ErrCode !== 0) {
    throw new Error(json.ErrMsg || `EastMoney ErrCode ${json.ErrCode}`);
  }
  const list = json.Data?.LSJZList ?? [];
  const total = json.TotalCount ?? list.length;
  if (!list.length && pageIndex === 1 && total > 0) {
    throw new Error("EastMoney 返回空列表");
  }
  const rows: NavPoint[] = [];
  for (const row of list) {
    const date = row.FSRQ;
    const nav = Number(row.DWJZ);
    if (!date || !Number.isFinite(nav) || nav <= 0) continue;
    let dailyReturnPct: number | undefined;
    const pct = row.JZZZL;
    if (pct != null && pct !== "" && pct !== "--") {
      const n = Number(pct);
      if (Number.isFinite(n)) dailyReturnPct = n;
    }
    rows.push({ date, nav, dailyReturnPct });
  }
  return { rows, total };
}

/** Full history oldest → newest (aligned with jjcode / akshare sort). */
export async function fetchEastMoneyNavHistory(
  code: string,
  options?: { maxPages?: number; pageConcurrency?: number },
): Promise<NavPoint[]> {
  const cap = effectiveNavMaxPages(options?.maxPages) ?? MAX_PAGES;
  const pageConcurrency = Math.max(1, options?.pageConcurrency ?? 4);
  const first = await fetchEastMoneyPage(code, 1);
  const pageCount = Math.max(1, Math.ceil(first.total / PAGE_SIZE));
  const pages = Math.min(cap, pageCount);
  const all = [...first.rows];
  for (let start = 2; start <= pages; start += pageConcurrency) {
    const count = Math.min(pageConcurrency, pages - start + 1);
    const indices = Array.from({ length: count }, (_, i) => start + i);
    const batch =
      pageConcurrency === 1
        ? [await fetchEastMoneyPage(code, indices[0]!)]
        : await Promise.all(indices.map((p) => fetchEastMoneyPage(code, p)));
    for (const { rows } of batch) all.push(...rows);
  }
  if (!all.length) throw new Error("未获取到有效净值，请检查基金代码或稍后重试");
  all.sort((a, b) => a.date.localeCompare(b.date));
  for (let i = 1; i < all.length; i++) {
    if (all[i].dailyReturnPct != null) continue;
    const prev = all[i - 1].nav;
    const cur = all[i].nav;
    if (prev > 0) {
      all[i].dailyReturnPct = Number((((cur - prev) / prev) * 100).toFixed(2));
    }
  }
  return all;
}

async function fetchSidecarNav(code: string): Promise<NavPoint[]> {
  const base = process.env.FUND_DATA_URL?.replace(/\/$/, "");
  if (!base) throw new Error("FUND_DATA_URL not set");
  const res = await fetch(`${base}/nav/${encodeURIComponent(normalizeCode(code))}`, { signal: AbortSignal.timeout(15_000), cache: "no-store" });
  if (!res.ok) throw new Error(`Sidecar HTTP ${res.status}`);
  const data = (await res.json()) as { points?: NavPoint[] };
  return data.points ?? [];
}

export async function fetchNavHistory(
  code: string,
  demoSeed?: { cost_nav: number; fixed_nav?: number },
  options?: { maxPages?: number; pageConcurrency?: number },
): Promise<NavPoint[]> {
  const source = navSource();
  if (source === "demo") {
    const { demoNavHistory } = await import("./fund-data");
    return demoNavHistory({
      code,
      name: code,
      shares: 1,
      cost_nav: demoSeed?.cost_nav ?? 1,
      fixed_nav: demoSeed?.fixed_nav,
    });
  }
  if (source === "sidecar") {
    const points = await fetchSidecarNav(code);
    if (!points.length || points.some((p) => !/^\d{4}-\d{2}-\d{2}$/.test(p.date) || !Number.isFinite(p.nav) || p.nav <= 0)) throw new Error("净值服务返回无效数据");
    return points.sort((a, b) => a.date.localeCompare(b.date));
  }
  return fetchEastMoneyNavHistory(code, {
    maxPages: options?.maxPages,
    pageConcurrency: options?.pageConcurrency,
  });
}
