"use client";

import {AnalysisOptions} from "@/components/settings/analysis-options";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { WatchlistImport } from "@/components/settings/watchlist-import";
import { WatchlistSheet } from "@/components/settings/watchlist-sheet";
import { useState } from "react";
import {
  TradeDialog,
  type Selection,
} from "@/components/settings/trade-dialog";
import type { Account, Trade } from "@/lib/portfolio/trade";
import { api, request } from "@/lib/http/client";
import { useSettingsDraftStore } from "@/stores/settings-draft-store";
import type { WatchlistItem } from "@/types/portfolio";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

export default function SettingsPage() {
  const qc = useQueryClient();
  const {
    data: account,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["watchlist"],
    queryFn: () => api.get<Account>("/api/v1/watchlist?details=1"),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const openCreate = useSettingsDraftStore((s) => s.openCreate);
  const openEdit = useSettingsDraftStore((s) => s.openEdit);

  const items = account?.items ?? [];
  const [selected, select] = useState<Selection | null>(null);
  const refresh = async () => {
    await Promise.all(
      ["ledger","watchlist", "portfolio", "analysis-summary", "asset-snapshots"].map(
        (key) => qc.invalidateQueries({ queryKey: [key] }),
      ),
    );
  };
  const save = useMutation({
    mutationFn: (next: WatchlistItem[]) =>
      request("/api/v1/watchlist", {
        method: "PUT",
        headers: { "x-watchlist-version": String(account?.version ?? 0) },
        body: next,
      }),
    onSuccess: async () => {
      await refresh();
      toast.success("已保存自选");
    },
    onError: (e) => {
      toast.error(e.message);
    },
  });
  const trade = useMutation({
    mutationFn: (t: Trade) => api.post("/api/v1/watchlist", t),
    onSuccess: async (_, t) => {
      await refresh();
      select(null);
      toast.success(t.side === "buy" ? "已记录买入" : "已记录卖出");
    },
    onError: async (e) => {
      toast.error(e.message);
      await refresh();
    },
  });
  function openTrade(item: WatchlistItem, side: Trade["side"]) {
    if (account && !save.isPending)
      select({ item, side, version: account.version });
  }
  const funds = items.filter((i) => i.kind !== "bank_wm");
  const banks = items.filter((i) => i.kind === "bank_wm");

  const remove = async (code: string) => {
    if (
      save.isPending ||
      !window.confirm("删除后将移除当前持仓，原始交易仍保留。已核对的账本可能需要重新确认期初。继续吗？")
    )
      return;
    const next = items.filter((i) => i.code !== code);
    try {
      await save.mutateAsync(next);
    } catch {
      /* mutation displays error */
    }
  };

  if (isError)
    return (
      <div role="alert" className="space-y-3">
        <p>持仓加载失败，请重试。</p>
        <Button onClick={() => refetch()}>重新加载</Button>
      </div>
    );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">系统设置</h1>
        <p className="text-sm text-muted-foreground">
          管理你的基金和银行理财，保存后自动更新资产统计
        </p>
      </div>

      <AnalysisOptions/>
      <WatchlistImport
        disabled={save.isPending || isLoading}
        onImport={async (next) => {
          await save.mutateAsync(next);
        }}
      />

      <Section
        title="基金自选"
        action={
          <Button
            disabled={save.isPending || isLoading}
            size="sm"
            onClick={() => openCreate("fund")}
          >
            <Plus />
            新增基金
          </Button>
        }
        rows={funds}
        isLoading={isLoading}
        onEdit={openEdit}
        onRemove={remove}
        onTrade={openTrade}
      />

      <Section
        title="银行理财"
        action={
          <Button
            disabled={save.isPending || isLoading}
            size="sm"
            onClick={() => openCreate("bank_wm")}
          >
            <Plus />
            新增理财
          </Button>
        }
        rows={banks}
        isLoading={isLoading}
        onEdit={openEdit}
        onRemove={remove}
        onTrade={openTrade}
      />

      {selected && (
        <TradeDialog
          {...selected}
          close={() => select(null)}
          save={trade.mutate}
          pending={trade.isPending}
        />
      )}
      {account?.recent.length ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">最近交易</h2>
          <div className="divide-y rounded-2xl border bg-white">
            {account.recent.map((t) => (
              <div
                key={t.version}
                className="flex flex-wrap justify-between gap-2 p-4 text-sm tabular-nums"
              >
                <div className="min-w-0 break-all">
                  <strong>
                    {t.side === "buy" ? "买入" : "卖出"} · {t.name}
                  </strong>
                  <p className="text-xs text-muted-foreground">
                    {t.date} · {t.code} · {t.quantity} 份 × {t.nav} · 手续费 ¥
                    {t.fee}
                  </p>
                </div>
                <div className="sm:text-right">
                  {t.side === "buy" ? "实付" : "到账"} ¥{t.cash.toFixed(2)}
                  {t.profit !== null && (
                    <p className="text-xs text-muted-foreground">
                      已实现盈亏 ¥{t.profit.toFixed(2)}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
      <WatchlistSheet
        items={items}
        onSave={async (next) => {
          await save.mutateAsync(next);
        }}
      />
    </div>
  );
}

function Section({
  title,
  action,
  rows,
  isLoading,
  onEdit,
  onRemove,
  onTrade,
}: {
  title: string;
  action: React.ReactNode;
  rows: WatchlistItem[];
  isLoading: boolean;
  onEdit: (item: WatchlistItem) => void;
  onTrade: (item: WatchlistItem, side: Trade["side"]) => void;
  onRemove: (code: string) => void;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{title}</h2>
        {action}
      </div>
      {isLoading ? (
        <p className="text-sm text-muted-foreground">加载中…</p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-white">
          <Table className="max-sm:block max-sm:[&_tbody]:block max-sm:[&_td]:whitespace-normal max-sm:[&_td]:[overflow-wrap:anywhere]">
            <TableHeader className="max-sm:hidden">
              <TableRow>
                <TableHead>代码</TableHead>
                <TableHead>名称</TableHead>
                <TableHead className="text-right">份额</TableHead>
                <TableHead className="text-right">成本净值</TableHead>
                <TableHead className="w-44" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-10 text-center text-muted-foreground"
                  >
                    还没有持仓，点击右上角添加。
                  </TableCell>
                </TableRow>
              ) : null}
              {rows.map((r) => (
                <TableRow
                  className="max-sm:grid max-sm:grid-cols-2 max-sm:p-2"
                  key={r.code}
                >
                  <TableCell>{r.code}</TableCell>
                  <TableCell className="sm:max-w-[200px] sm:truncate">
                    {r.name}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <span className="sm:hidden">份额 </span>
                    {r.shares}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <span className="sm:hidden">成本 </span>
                    {r.cost_nav}
                  </TableCell>
                  <TableCell className="max-sm:col-span-2">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-red-600 max-sm:flex-1"
                        onClick={() => onTrade(r, "buy")}
                      >
                        买入
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-emerald-700 max-sm:flex-1"
                        disabled={!r.shares}
                        onClick={() => onTrade(r, "sell")}
                      >
                        卖出
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onEdit(r)}
                        aria-label="编辑"
                      >
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onRemove(r.code)}
                        aria-label="删除"
                      >
                        <Trash2 className="text-destructive" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}
