import test from 'node:test';
import assert from 'node:assert/strict';
import { estimate, reference } from '../src/lib/market/model';
import { parse } from '../src/lib/market/quotes';
import { watchlistSchema } from '../src/lib/portfolio/watchlist-schema';
import { buildPositionRow, portfolioTotals } from '../src/lib/portfolio/fund-data';
const item={code:'000001',name:'沪深300 ETF',shares:100,cost_nav:1};
const quote={time:'2026-12-14 14:30:00',pct:-2,price:98,previous:100,source:'腾讯'};
const board={asOf:Date.parse('2026-12-14T08:00:00Z'),quotes:{sh000300:quote}};
function portfolio(date:string){
 const items=[item,{...item,code:'000002',name:'债券基金'}];
 const rows=items.map(i=>({...buildPositionRow(i,[{date,nav:2,dailyReturnPct:1}]),净值日期:date}));
 const totals=portfolioTotals(rows);
 return {items,rows,totals,fundRows:rows,bankRows:[],bankTotals:portfolioTotals([]),fundTotals:totals,errors:[],loadedAt:0};
}
test('仅估算已匹配的部分，缺少报价或净值过期不显示零收益',()=>{
 const snap=portfolio('2026-12-11');
 assert.equal(estimate(snap,board).total,-4);
 assert.equal(estimate(snap,board).count,1);
 assert.equal(estimate(snap,{...board,quotes:{}}).total,null);
 assert.equal(estimate(portfolio('2026-11-30'),board).total,null);
 assert.equal(estimate(snap,{...board,quotes:{sh000300:{...quote,time:'2026-12-11 15:00:00'}}}).total,null);
});
test('净值已公布不叠加指数，手动覆盖优先',()=>{
 assert.equal(estimate(portfolio('2026-12-14'),board).total,3.96);
 assert.equal(reference(watchlistSchema.parse([{...item,benchmark:'hkHSI'}])[0]),'hkHSI');
 assert.equal(reference({...item,benchmark:'none'}),undefined);
});
test('美股时间换算，黄金以昨收计算，拒绝异常报价',()=>{
 assert.equal(parse('us.INX','sp,100,0,2026-12-12 05:40:08,2','新浪')?.time,'2026-12-11 16:40:08');
 assert.equal(parse('hf_XAU','101,0,0,0,0,0,14:00:00,100,0,0,0,0,2026-12-14','新浪')?.pct.toFixed(2),'1.00');
 assert.equal(parse('hkHSI','','腾讯'),undefined);
});
