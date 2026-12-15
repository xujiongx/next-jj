import test from "node:test";
import assert from "node:assert/strict";
import { report, replay, type EventRow } from "../src/lib/portfolio/ledger";
import { metrics } from "../src/lib/portfolio/performance";
import {
  buildPositionRow,
  portfolioTotals,
} from "../src/lib/portfolio/fund-data";
import { periodStart } from "../src/lib/portfolio/period";
const item = {
  name: "测试",
  code: "000001",
  shares: 100,
  cost_nav: 1,
  fixed_nav: 1,
};
const date = "2026-01-01";
const start = (nav = 1, shares = 100): EventRow => ({
  side: "opening",
  date: "2025-12-31",
  version: 1,
  items: [{ ...item, shares, fixed_nav: nav }],
});
const sale: EventRow = {
  ...item,
  date,
  side: "sell",
  unit: "shares",
  version: 2,
  value: 40,
  nav: 1.2,
  fee: 1,
  cash: 47,
  profit: 7,
  quantity: 40,
  cost: 1,
  balance: 60,
};
function check(events: EventRow[], nav: number) {
  const r = report(events, { "000001": [{ date, nav }] }, date, date);
  assert.equal(r.total?.delta, 0);
  return r.total!;
}
test("跨年卖出不重复计算期初浮盈", () => {
  const r = check([start(1.1), sale], 1.25);
  assert.equal(r.pnl, 12);
  assert.equal(r.realized, 7);
  assert.equal(r.b, 75);
});
test("净投入不计收益，清仓保留卖出结果", () => {
  assert.equal(
    check(
      [start(1, 10000), { ...sale, side: "buy", value: 3000, fee: 0, nav: 1 }],
      1,
    ).pnl,
    0,
  );
  assert.equal(check([start(), { ...sale, value: 100 }], 1).pnl, 19);
});
test("现金分红、再投、独立费用和冲正", () => {
  const div: EventRow = {
    ...item,
    date,
    side: "dividend",
    version: 3,
    nav: 1,
    value: 5,
  };
  assert.equal(check([start(), div], 0.95).pnl, 0);
  assert.equal(
    check([start(), { ...div, side: "reinvest", nav: 0.95 }], 0.95).pnl,
    0,
  );
  assert.equal(check([start(), { ...div, side: "fee" }], 1).pnl, -5);
  assert.equal(
    check([start(), sale, { side: "reverse", target: 2, date, version: 4 }], 1)
      .pnl,
    0,
  );
});
test("补录按确认日重算，调整暂停，缺值不报零", () => {
  const b = start();
  assert.equal(
    replay(b, [
      sale,
      { ...sale, date: "2026-01-02", version: 3, side: "buy", value: 10 },
    ]).items[0].shares,
    70,
  );
  assert.ok(
    report([b, { side: "adjust", items: [], version: 2, date }], {}, date, date)
      .error,
  );
  assert.equal(report([b], {}, date, date).total?.pnl, null);
  assert.equal(periodStart("2024-03-31", "近1月"), "2024-02-29");
});
test("手工估算无前值时为空，已清仓不阻塞汇总", () => {
  const totals = portfolioTotals([
    buildPositionRow(item, []),
    buildPositionRow({ ...item, fixed_nav: undefined, shares: 0 }, []),
  ]);
  assert.equal(totals.估算日盈亏, null);
  assert.equal(totals.总市值, 100);
});
test("现金流分段与回撤", () => {
  const r = metrics([
    { start: date, a: 100, b: 210, pnl: 10, net: 100, delta: 0 },
    { start: "2026-01-02", a: 210, b: 189, pnl: -21, net: 0, delta: 0 },
  ]);
  assert.equal(r.rate?.toFixed(2), "-0.01");
  assert.equal(r.drop?.toFixed(1), "-0.1");
});
