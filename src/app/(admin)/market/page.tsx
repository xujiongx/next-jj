"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/http/client";
import { usePortfolio, useRefreshPortfolio } from "@/hooks/use-portfolio";
import {
  day,
  estimate,
  ids,
  group,
  groups,
  labels,
  type Board,
} from "@/lib/market/model";

const number = new Intl.NumberFormat("zh-CN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const signed = (v: number) => (v > 0 ? "+" : "") + number.format(v);
const color = (v: number) =>
  v > 0 ? "text-rose-600" : v < 0 ? "text-emerald-700" : "text-slate-600";
export default function MarketPage() {
  const market = useQuery({
    queryKey: ["market"],
    queryFn: () => api.get<Board>("/api/v1/market"),
    refetchInterval: 60000,
    staleTime: 20000,
    retry: 1,
    refetchOnWindowFocus: true,
  });
  const portfolio = usePortfolio();
  const refresh = useRefreshPortfolio();
  const busy = market.isFetching || refresh.isPending;
  const board = market.data;
  const impact =
    board && portfolio.data && !market.isError && !portfolio.isError
      ? estimate(portfolio.data, board)
      : null;
  const top = impact?.rows[0];
  const max = Math.max(
    0.01,
    ...Object.values(board?.quotes ?? {}).map((q) => Math.abs(q.pct)),
  );
  return (
    <div className="space-y-5 tabular-nums">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">今日大盘</h1>
          <p className="mt-1 text-xs text-slate-500">
            {board
              ? new Date(board.asOf).toLocaleString("zh-CN", {
                  timeZone: "Asia/Shanghai",
                })
              : "行情"}{" "}
            · 每分钟更新 · 报价可能延迟
          </p>
        </div>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => {
            void market.refetch();
            refresh.mutate();
          }}
        >
          <RefreshCw className={busy ? "animate-spin" : ""} />
          刷新行情与净值
        </Button>
      </header>
      {market.isError && (
        <p role="alert" className="text-amber-800">
          行情更新失败，已暂停估算。
          {board ? "下方保留上次报价。" : "请稍后刷新。"}
        </p>
      )}
      {board && (
        <div className="grid gap-4 lg:grid-cols-2">
          {groups.map((g) => (
            <section
              key={g}
              className="overflow-hidden rounded-2xl border bg-white px-4 py-3 sm:px-5"
            >
              <div className="flex items-center justify-between pb-2">
                <h2 className="font-semibold">{g}</h2>
                <span className="text-xs text-slate-500">
                  {g === "美股" ? "纽约时间" : "北京时间"}
                </span>
              </div>
              {ids
                .filter((id) => group(id) === g)
                .map((id) => {
                  const q = board.quotes[id];
                  return (
                    <div
                      key={id}
                      className="grid grid-cols-[1fr_auto_auto] items-center gap-2 border-t border-slate-100 py-2 text-sm sm:gap-4"
                    >
                      <div>
                        <p className="font-medium">{labels[id]}</p>
                        <div className="text-[11px] text-slate-500">
                          {q
                            ? q.source +
                              " " +
                              q.time.slice(5, 16) +
                              (q.time.slice(0, 10) !==
                              day(board.asOf, g === "美股")
                                ? " · 历史"
                                : "")
                            : "暂无报价"}
                        </div>
                      </div>
                      {q && (
                        <>
                          <div className="text-right">
                            <div className="font-semibold">
                              {number.format(q.price)}
                            </div>
                            <div className="text-xs text-slate-500">
                              {id === "hf_XAU"
                                ? "美元/盎司"
                                : id === "gds_AU9999"
                                  ? "元/克"
                                  : signed(q.price - q.previous) + " 点"}
                            </div>
                          </div>
                          <div
                            className={
                              "w-[72px] text-right font-semibold sm:w-24 " +
                              color(q.pct)
                            }
                          >
                            {signed(q.pct)}%
                            <div className="relative mt-1 h-1 rounded bg-slate-100">
                              <div
                                className="absolute h-full rounded bg-current"
                                style={{
                                  width: (Math.abs(q.pct) / max) * 50 + "%",
                                  ...(q.pct < 0
                                    ? { right: "50%" }
                                    : { left: "50%" }),
                                }}
                              />
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
            </section>
          ))}
        </div>
      )}
      {market.isLoading && (
        <div className="rounded-xl bg-white p-6" role="status">
          正在获取各市场报价…
        </div>
      )}
      <section className="overflow-hidden rounded-2xl border bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 sm:p-5">
          <h2 className="font-semibold">我的持仓 · 今日预估</h2>
          <Link
            className="text-sm text-sky-700 hover:underline"
            href="/settings"
          >
            管理持仓与参考指数 →
          </Link>
        </div>
        {(portfolio.isError || refresh.isError) && (
          <p role="alert" className="px-5 pb-5 text-amber-800">
            持仓读取失败，请重新刷新。
            {refresh.isError ? "已保留上次持仓。" : ""}
          </p>
        )}
        {portfolio.isLoading && <p className="px-5 pb-5">正在加载基金净值…</p>}
        {impact &&
          (!impact.rows.length ? (
            <p className="px-5 pb-5 text-sm">
              还没有持仓。添加基金后即可查看预估影响。
            </p>
          ) : (
            <>
              <div className="mx-4 flex flex-wrap items-center gap-x-8 gap-y-2 rounded-xl bg-slate-50 p-4">
                <div>
                  <div className="text-xs text-slate-600">
                    已覆盖部分合计（元）
                  </div>
                  <strong className={"text-3xl " + color(impact.total ?? 0)}>
                    {impact.total == null ? "—" : signed(impact.total)}
                  </strong>
                </div>
                <div className="min-w-0 text-sm leading-6">
                  <p>
                    已计入 {impact.count} / {impact.rows.length} 笔持仓
                  </p>
                  {top?.amount ? (
                    <p className="break-words">
                      影响最大的是 {top.item.name}{" "}
                      <b className={color(top.amount)}>
                        {signed(top.amount)} 元
                      </b>
                    </p>
                  ) : !impact.count ? (
                    <p>暂无可计入的持仓，请查看下方原因。</p>
                  ) : null}
                </div>
              </div>
              <div className="p-3 sm:p-5 text-sm">
                <div className="mb-2 grid grid-cols-[minmax(0,1fr)_64px_88px] sm:grid-cols-[1fr_70px_92px] [overflow-wrap:anywhere] text-xs text-slate-500">
                  <span>基金 / 估算依据</span>
                  <span className="text-right">涨跌幅</span>
                  <span className="text-right">影响（元）</span>
                </div>
                {impact.rows.map((r) => (
                  <div
                    key={r.item.code}
                    className="grid grid-cols-[minmax(0,1fr)_64px_88px] sm:grid-cols-[1fr_70px_92px] [overflow-wrap:anywhere] items-center border-t py-3"
                  >
                    <div className="min-w-0">
                      <p className="break-words font-medium">{r.item.name}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {r.item.code} · {r.reason}
                      </p>
                    </div>
                    <div className={"text-right " + color(r.rate ?? 0)}>
                      {r.rate == null ? "—" : signed(r.rate) + "%"}
                    </div>
                    <div
                      className={
                        "text-right font-semibold " + color(r.amount ?? 0)
                      }
                    >
                      {r.amount == null ? "—" : signed(r.amount)}
                    </div>
                  </div>
                ))}
                <p className="pt-3 text-xs leading-6 text-slate-500">
                  优先采用今日公布的基金日涨跌。未更新时，按最近市值 ×
                  参考行情当日涨跌幅估算。美股按纽约交易日计算。估算假设持仓不变、与参考行情同步，未计汇率、仓位和跟踪偏差。未覆盖项不计入合计。
                </p>
              </div>
            </>
          ))}
      </section>
    </div>
  );
}
