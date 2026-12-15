"use client";

import { PnlText } from "@/components/admin/pnl-text";
import { StatCard } from "@/components/admin/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/http/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { History } from "lucide-react";
import { toast } from "sonner";

interface AnalysisSummary {
  breakdown: { 类目: string; 市值: number; 占比: number }[];
  gap: {
    类目: string;
    当前占比: number;
    目标占比: number;
    偏离百分点: number;
    建议调整金额: number;
  }[];
  contributions: {
    名称: string;
    代码: string;
    浮动盈亏: number;
    贡献度: number|null;
  }[];
  alerts: { level: "warn" | "info"; title: string; detail: string }[];
}

interface SnapshotRow {
  date: string;
  total_market: number;
  fund_market: number;
  bank_market: number;
  source?: string;
}

export default function AnalysisPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["analysis-summary"],
    queryFn: () => api.get<AnalysisSummary>("/api/v1/analysis/summary"),
  });
  const { data: snapshots = [] } = useQuery({
    queryKey: ["asset-snapshots"],
    queryFn: () => api.get<SnapshotRow[]>("/api/v1/snapshots"),
  });
  const backfill = useMutation({
    mutationFn: () =>
      api.post<{ days: number; from: string | null; to: string | null }>(
        "/api/v1/snapshots/backfill",
        { period: "近1年" },
      ),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["asset-snapshots"] });
      toast.success(`已补 ${res.days} 天快照（${res.from} ~ ${res.to}）`);
    },
    onError: () => toast.error("需要自动更新的基金历史净值，手工资产无法单独模拟"),
  });

  if (isLoading) {
    return <Skeleton className="h-64 w-full rounded-2xl" />;
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      <LabelBlock />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          总资产快照共 {snapshots.length} 条
        </p>
        <Button
          variant="outline"
          size="sm"
          disabled={backfill.isPending}
          onClick={() => backfill.mutate()}
        >
          <History className={backfill.isPending ? "animate-spin" : ""} />
          按当前持仓模拟近一年
        </Button>
      </div>

      {snapshots.length > 0 ? (
        <Card className="rounded-2xl border-[var(--admin-line)]">
          <CardHeader>
            <CardTitle>近期总资产快照</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table className="mobile-records">
              <TableHeader>
                <TableRow>
                  <TableHead>日期</TableHead>
                  <TableHead className="text-right">总资产</TableHead>
                  <TableHead className="text-right">基金</TableHead>
                  <TableHead className="text-right">理财</TableHead>
                  <TableHead>来源</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {snapshots.slice(-8).reverse().map((s) => (
                  <TableRow key={s.date}>
                    <TableCell data-label="日期">{s.date}</TableCell>
                    <TableCell data-label="总资产" className="text-right tabular-nums">
                      {s.total_market.toLocaleString("zh-CN")}
                    </TableCell>
                    <TableCell data-label="基金" className="text-right tabular-nums">
                      {s.fund_market.toLocaleString("zh-CN")}
                    </TableCell>
                    <TableCell data-label="理财" className="text-right tabular-nums">
                      {s.bank_market.toLocaleString("zh-CN")}
                    </TableCell>
                    <TableCell data-label="来源" className="text-muted-foreground text-xs">
                      {s.source === "estimated" ? "模拟" : "实录"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-2 gap-2 sm:gap-4">
        {data.breakdown.map((b) => (
          <StatCard
            key={b.类目}
            title={`${b.类目}占比`}
            value={`${b.占比}%`}
            hint={`市值 ¥${b.市值.toLocaleString("zh-CN")}`}
          />
        ))}
      </div>

      <Card className="rounded-2xl border-[var(--admin-line)]">
        <CardHeader>
          <CardTitle>目标配比偏离</CardTitle>{!data.gap.length&&<p>估值不全或无持仓，暂停配比建议。</p>}
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table className="mobile-records">
            <TableHeader>
              <TableRow>
                <TableHead>类目</TableHead>
                <TableHead className="text-right">当前</TableHead>
                <TableHead className="text-right">目标</TableHead>
                <TableHead className="text-right">偏离</TableHead>
                <TableHead className="text-right">建议调整</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.gap.map((g) => (
                <TableRow key={g.类目}>
                  <TableCell data-label="类目">{g.类目}</TableCell>
                  <TableCell data-label="当前" className="text-right">{g.当前占比}%</TableCell>
                  <TableCell data-label="目标" className="text-right">{g.目标占比}%</TableCell>
                  <TableCell data-label="偏离" className="text-right">
                    <PnlText value={g.偏离百分点} suffix=" pt" />
                  </TableCell>
                  <TableCell data-label="建议调整" className="text-right tabular-nums">
                    {g.建议调整金额.toLocaleString("zh-CN")}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card className="rounded-2xl border-[var(--admin-line)]">
        <CardHeader>
          <CardTitle>盈亏贡献</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {data.contributions.slice(0, 8).map((c) => (
              <div
                key={c.代码}
                className="flex items-center justify-between text-sm"
              >
                <span className="truncate">{c.名称}</span>
                <span className="tabular-nums">
                  <PnlText value={c.浮动盈亏} /> {c.贡献度!=null&&<> · {c.贡献度}%</>}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">提醒</h2>
        <div className="flex flex-col gap-2">
          {data.alerts.length === 0 ? (
            <p className="text-sm text-muted-foreground">暂无触发提醒</p>
          ) : (
            data.alerts.map((a, i) => (
              <div
                key={i}
                className="flex items-start gap-2 rounded-xl border border-[var(--admin-line)] bg-white px-3 py-2"
              >
                <Badge variant={a.level === "warn" ? "destructive" : "secondary"}>
                  {a.level === "warn" ? "注意" : "提示"}
                </Badge>
                <div>
                  <p className="text-sm font-medium">{a.title}</p>
                  <p className="text-xs text-muted-foreground">{a.detail}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

function LabelBlock() {
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">分析与提醒</h1>
      <p className="text-sm text-muted-foreground">
        目标配比、贡献度与阈值提醒（配置见系统设置）
      </p>
    </div>
  );
}