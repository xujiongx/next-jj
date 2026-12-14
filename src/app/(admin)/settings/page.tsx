"use client";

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
import { api } from "@/lib/http/client";
import { useSettingsDraftStore } from "@/stores/settings-draft-store";
import type { WatchlistItem } from "@/types/portfolio";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

export default function SettingsPage() {
  const qc = useQueryClient();
  const { data: items = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["watchlist"],
    queryFn: () => api.get<WatchlistItem[]>("/api/v1/watchlist"),
  });
  const openCreate = useSettingsDraftStore((s) => s.openCreate);
  const openEdit = useSettingsDraftStore((s) => s.openEdit);

  const save = useMutation({
    mutationFn: (next: WatchlistItem[]) =>
      api.put<WatchlistItem[]>("/api/v1/watchlist", next),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["watchlist"] });
      qc.invalidateQueries({ queryKey: ["portfolio"] });
      qc.invalidateQueries({ queryKey: ["analysis-summary"] });
      qc.invalidateQueries({ queryKey: ["asset-snapshots"] });
      toast.success("已保存自选");
    },
    onError: () => toast.error("保存失败"),
  });

  const funds = items.filter((i) => i.kind !== "bank_wm");
  const banks = items.filter((i) => i.kind === "bank_wm");

  const remove = async (code: string) => {
    if (save.isPending || !window.confirm("确定删除这条持仓吗？此操作会移除该持仓记录。")) return;
    const next = items.filter((i) => i.code !== code);
    try { await save.mutateAsync(next); } catch { /* mutation displays error */ }
  };

  if (isError) return <div role="alert" className="space-y-3"><p>持仓加载失败，请重试。</p><Button onClick={() => refetch()}>重新加载</Button></div>;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">系统设置</h1>
        <p className="text-sm text-muted-foreground">
          管理你的基金和银行理财，保存后自动更新资产统计
        </p>
      </div>

      <WatchlistImport
        disabled={save.isPending || isLoading}
        onImport={async (next) => {
          await save.mutateAsync(next);
        }}
      />

      <Section
        title="基金自选"
        action={
          <Button disabled={save.isPending || isLoading} size="sm" onClick={() => openCreate("fund")}>
            <Plus />
            新增基金
          </Button>
        }
        rows={funds}
        isLoading={isLoading}
        onEdit={openEdit}
        onRemove={remove}
      />

      <Section
        title="银行理财"
        action={
          <Button disabled={save.isPending || isLoading} size="sm" onClick={() => openCreate("bank_wm")}>
            <Plus />
            新增理财
          </Button>
        }
        rows={banks}
        isLoading={isLoading}
        onEdit={openEdit}
        onRemove={remove}
      />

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
}: {
  title: string;
  action: React.ReactNode;
  rows: WatchlistItem[];
  isLoading: boolean;
  onEdit: (item: WatchlistItem) => void;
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
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>代码</TableHead>
                <TableHead>名称</TableHead>
                <TableHead className="text-right">份额</TableHead>
                <TableHead className="text-right">成本净值</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">还没有持仓，点击右上角添加。</TableCell></TableRow> : null}
              {rows.map((r) => (
                <TableRow key={r.code}>
                  <TableCell>{r.code}</TableCell>
                  <TableCell className="max-w-[200px] truncate">{r.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.shares}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.cost_nav}</TableCell>
                  <TableCell className="text-right">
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