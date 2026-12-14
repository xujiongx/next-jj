import test from "node:test";
import assert from "node:assert/strict";
import { buildPositionRow, portfolioTotals } from "../src/lib/portfolio/fund-data";
import { watchlistSchema } from "../src/lib/portfolio/watchlist-schema";
const item = { code: "000001", name: "测试基金", shares: 100, cost_nav: 1 };
test("daily profit uses yesterday's market value", () => {
  const row = buildPositionRow(item, [{ date: "2026-12-11", nav: 1.1, dailyReturnPct: 10 }]);
  assert.equal(row.估算日盈亏, 10);
});
test("missing NAV never turns unknown assets into losses", () => {
  const rows = [buildPositionRow(item, []), buildPositionRow({ ...item, code: "BANK", kind: "bank_wm", fixed_nav: 1.1 }, [])];
  const totals = portfolioTotals(rows);
  assert.equal(totals.总市值, null);
  assert.equal(totals.浮动盈亏, null);
  assert.equal(totals.总成本, 200);
});
test("manual fund NAV is included", () => { assert.equal(buildPositionRow({ ...item, fixed_nav: 1.2 }, []).市值, 120); });
test("watchlist rejects normalized duplicates, invalid dates and numbers", () => {
  assert.equal(watchlistSchema.safeParse([item, { ...item, code: "1" }]).success, false);
  assert.equal(watchlistSchema.safeParse([{ ...item, shares: -1 }]).success, false);
  assert.equal(watchlistSchema.safeParse([{ ...item, maturity_date: "2026-02-30" }]).success, false);
  assert.equal(watchlistSchema.safeParse([{ ...item, code: "arbitrary" }]).success, false);
});
