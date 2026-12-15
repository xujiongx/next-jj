"use client";

import {LedgerPanel} from "@/components/portfolio/ledger-panel";
import { StatCard } from "@/components/admin/stat-card";
import { PnlText } from "@/components/admin/pnl-text";
import { PositionsTable } from "@/components/portfolio/positions-table";
import { PortfolioTrendChart } from "@/components/portfolio/portfolio-trend-chart";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { usePortfolio, useRefreshPortfolio } from "@/hooks/use-portfolio";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";
import { summarizePortfolioErrors } from "@/lib/portfolio/format-portfolio-errors";
import { toast } from "sonner";

export default function StatsPage() {
  const { data, isLoading, isError, refetch } = usePortfolio();
  const refresh = useRefreshPortfolio();
  const fundCodes = useMemo(
    () => (data?.items.filter((i) => i.kind !== "bank_wm") ?? []).slice(0, 3).map((i) => i.code),
    [data],
  );
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);

  const chartCodes = selectedCodes.length > 0 ? selectedCodes : fundCodes;
  const navErrors = useMemo(
    () => (data ? summarizePortfolioErrors(data.errors) : null),
    [data],
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-48" />
        <div className="grid gap-2 grid-cols-2 md:gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return <div role="alert" className="space-y-3"><p className="text-destructive">加载失败，请稍后重试</p><Button onClick={() => refetch()}>重新加载</Button></div>;
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">收益统计</h1>
          <p className="hidden md:block text-sm text-muted-foreground">
            汇总基金与银行理财持仓；基金净值来自东方财富，以公布的净值日期为准
          </p>
        </div>
        <Button
          variant="outline"
          disabled={refresh.isPending}
          onClick={async () => {
            try {
              await refresh.mutateAsync();
              toast.success("已刷新净值缓存");
            } catch {
              toast.error("刷新失败");
            }
          }}
        >
          <RefreshCw className={refresh.isPending ? "animate-spin" : ""} />
          刷新净值
        </Button>
      </div>

      {data.items.length === 0 ? <div className="rounded-2xl border border-dashed bg-white p-8 text-center"><h2 className="text-lg font-semibold">从第一笔持仓开始</h2><p className="my-3 text-sm text-muted-foreground">添加基金或银行理财后，即可查看资产汇总和收益走势。</p><Link href="/settings" className="inline-flex rounded-lg bg-slate-900 px-4 py-2 text-sm text-white">添加我的持仓</Link></div> : null}
      {navErrors ? (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <p className="font-medium">
            部分净值暂时无法获取（{navErrors.count} 只基金），总资产和收益暂不汇总。
          </p>
          <p className="mt-2 text-amber-800">{navErrors.message}</p>
          {navErrors.codes.length ? (
            <p className="mt-2 text-xs text-amber-700">
              涉及代码：{navErrors.codes.join("、")}
            </p>
          ) : null}
        </div>
      ) : null}
      <Card className="rounded-2xl border-[var(--admin-line)] bg-[var(--admin-card)]">
        <CardHeader>
          <CardTitle className="text-base text-[var(--admin-muted)]">持仓市值</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-3xl [overflow-wrap:anywhere] sm:text-4xl font-semibold tabular-nums">
            {data.totals.总市值 == null ? "—" : "¥" + data.totals.总市值.toLocaleString("zh-CN", { minimumFractionDigits: 2 })}
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-x-1 text-sm">
            浮动盈亏{" "}
            <PnlText value={data.totals.浮动盈亏} />
            <span className="mx-2 text-muted-foreground">·</span>
            最新净值日估算（{data.rows.filter(r=>r.份额>0&&r.估算日盈亏!=null).length}/{data.rows.filter(r=>r.份额>0).length}） <PnlText value={data.totals.估算日盈亏} />
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-2 grid-cols-2 md:gap-4 lg:grid-cols-4">
        <StatCard
          title="基金市值"
          value={`¥${data.fundTotals.总市值?.toLocaleString("zh-CN") ?? "—"}`}
        />
        <StatCard
          title="理财市值"
          value={`¥${data.bankTotals.总市值?.toLocaleString("zh-CN") ?? "—"}`}
        />
        <StatCard
          title="总成本"
          value={`¥${data.totals.总成本?.toLocaleString("zh-CN") ?? "—"}`}
        />
        <StatCard
          title="持仓浮动收益率"
          value={<PnlText value={data.totals.收益率} suffix="%" />}
        />
      </div>

      <LedgerPanel snap={data}/>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">基金持仓</h2>
        <PositionsTable rows={data.fundRows} title="基金" />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">银行理财</h2>
        <PositionsTable rows={data.bankRows} title="银行理财" />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">基金净值对比（起点 100）</h2>
        <div className="flex flex-wrap gap-2">
          {data.items
            .filter((i) => i.kind !== "bank_wm")
            .slice(0, 8)
            .map((i) => {
              const on = chartCodes.includes(i.code);
              return (
                <Button
                  key={i.code}
                  size="sm"
                  variant={on ? "default" : "outline"}
                  onClick={() =>
                    setSelectedCodes((prev) =>
                      prev.includes(i.code)
                        ? prev.filter((c) => c !== i.code)
                        : [...prev, i.code],
                    )
                  }
                >
                  {i.code}
                </Button>
              );
            })}
        </div>
        <Card className="rounded-2xl border-[var(--admin-line)]">
          <CardContent className="pt-6">
            <PortfolioTrendChart
              items={data.items}
              codes={chartCodes}
              navMap={data.navMap ?? {}}
            />
          </CardContent>
        </Card>
      </section>

    </div>
  );
}