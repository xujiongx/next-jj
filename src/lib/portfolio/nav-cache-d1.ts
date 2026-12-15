import type { NavPoint } from "@/types/portfolio";
import { database } from "@/lib/storage/database";
import { normalizeCode } from "./fund-data";

const TTL_MS = 6 * 60 * 60 * 1000;

export async function readFundNavCache(
  code: string,allowExpired=false,
): Promise<NavPoint[] | undefined> {
  try {
    const fundCode = normalizeCode(code);
    const row = await database()
      .prepare(
        "SELECT points_json, updated_at FROM fund_nav_cache WHERE fund_code = ?",
      )
      .bind(fundCode)
      .first<{ points_json: string; updated_at: number }>();
    if (!row) return undefined;
    if (!allowExpired && Date.now() - row.updated_at > TTL_MS) return undefined;
    const parsed = JSON.parse(row.points_json) as NavPoint[];
    return Array.isArray(parsed) && parsed.length ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export async function writeFundNavCache(
  code: string,
  points: NavPoint[],
): Promise<void> {
  if (!points.length) return;
  try {
    const fundCode = normalizeCode(code);
    const previous=await readFundNavCache(code,true)??[];
    const merged=Array.from(new Map([...previous,...points].map(p=>[p.date,p])).values()).sort((a,b)=>a.date.localeCompare(b.date)).slice(-1000);
    await database()
      .prepare(
        `INSERT INTO fund_nav_cache (fund_code, points_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(fund_code) DO UPDATE SET
           points_json = excluded.points_json,
           updated_at = excluded.updated_at`,
      )
      .bind(fundCode, JSON.stringify(merged), Date.now())
      .run();
  } catch {
    /* D1 unavailable in some dev setups */
  }
}