import next from "./.open-next/worker.js";
import { fetchNavHistory } from "./src/lib/portfolio/nav-fetcher";
import { day } from "./src/lib/market/model";
import {
  portfolioTotals,
  buildPositionRow,
  isManualNav,
} from "./src/lib/portfolio/fund-data";
export default {
  fetch: next.fetch,
  async scheduled(controller, env) {
    const db = env.DB,
      now = controller.scheduledTime,
      date = day(now);
    const funds = await db
      .prepare(
        "SELECT DISTINCT json_extract(j.value,'$.code') AS fund FROM documents d,json_each(d.content) j LEFT JOIN nav_jobs n ON n.code=json_extract(j.value,'$.code') WHERE d.name='watchlist.json' AND json_extract(j.value,'$.kind')='fund' AND json_extract(j.value,'$.fixed_nav') IS NULL AND json_extract(j.value,'$.shares')>0 AND coalesce(n.checked,0)<? ORDER BY coalesce(n.checked,0),fund LIMIT 6",
      )
      .bind(now - 3 * 3600000)
      .all();
    for (const { fund } of funds.results) {
      try {
        const points = await fetchNavHistory(fund, undefined, {
          maxPages: 2,
          pageConcurrency: 1,
        });
        const old = await db
          .prepare("SELECT points_json FROM fund_nav_cache WHERE fund_code=?")
          .bind(fund)
          .first("points_json");
        const series = Array.from(
          new Map(
            [...JSON.parse(old || "[]"), ...points].map((p) => [p.date, p]),
          ).values(),
        )
          .sort((a, b) => a.date.localeCompare(b.date))
          .slice(-1000);
        await db.batch([
          db
            .prepare(
              "INSERT OR REPLACE INTO fund_nav_cache(fund_code,points_json,updated_at) VALUES(?,?,?)",
            )
            .bind(fund, JSON.stringify(series), now),
          db
            .prepare("INSERT OR REPLACE INTO nav_jobs VALUES(?,?,0)")
            .bind(fund, now),
        ]);
      } catch {
        await db
          .prepare(
            "INSERT INTO nav_jobs VALUES(?,?,1) ON CONFLICT(code) DO UPDATE SET checked=excluded.checked,failures=failures+1",
          )
          .bind(fund, now)
          .run();
      }
    }
    const accounts = await db
      .prepare(
        "SELECT d.user_id,d.content,d.version FROM documents d LEFT JOIN closing_values c ON c.user_id=d.user_id AND c.date=? WHERE d.name='watchlist.json' ORDER BY coalesce(c.checked,0) LIMIT 8",
      )
      .bind(date)
      .all();
    for (const account of accounts.results) {
      const items = JSON.parse(account.content);
      const prices = await db
        .prepare(
          "SELECT fund_code,json_extract(points_json,'$[#-1]') point FROM fund_nav_cache WHERE fund_code IN (SELECT value FROM json_each(?))",
        )
        .bind(JSON.stringify(items.map((i) => i.code)))
        .all();
      const last = new Map(
        prices.results.map((p) => [p.fund_code, JSON.parse(p.point)]),
      );
      const rows = items.map((i) =>
        buildPositionRow(i, last.has(i.code) ? [last.get(i.code)] : []),
      );
      const ready = items.every(
        (i, k) =>
          !i.shares ||
          (isManualNav(i) ? i.nav_updated_at : rows[k].净值日期) === date,
      );
      const t = portfolioTotals(rows);
      const snapshot =
        ready && t.总市值 != null
          ? {
              date,
              total_market: t.总市值,
              total_cost: t.总成本,
              total_pnl: t.浮动盈亏,
              fund_market:
                portfolioTotals(rows.filter((r) => r.类目 === "基金")).总市值 ??
                0,
              bank_market:
                portfolioTotals(rows.filter((r) => r.类目 === "银行理财"))
                  .总市值 ?? 0,
              source: "live",
            }
          : null;
      await db
        .prepare(
          "INSERT INTO closing_values(user_id,date,revision,content,checked) SELECT user_id,?,version,?,? FROM documents WHERE user_id=? AND name='watchlist.json' AND version=? ON CONFLICT(user_id,date) DO UPDATE SET revision=excluded.revision,content=excluded.content,checked=excluded.checked",
        )
        .bind(
          date,
          JSON.stringify(snapshot),
          now,
          account.user_id,
          account.version,
        )
        .run();
    }
  },
};
