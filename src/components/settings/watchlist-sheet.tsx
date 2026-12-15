"use client";

import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useSettingsDraftStore } from "@/stores/settings-draft-store";
import { ids, labels } from "@/lib/market/model";
import { useState } from "react";
import { watchlistItemSchema } from "@/lib/portfolio/watchlist-schema";
import type { WatchlistItem } from "@/types/portfolio";

export function WatchlistSheet({
  items,
  onSave,
}: {
  items: WatchlistItem[];
  onSave: (next: WatchlistItem[]) => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const { drawerOpen, editing, originalCode, closeDrawer } =
    useSettingsDraftStore();

  if (!editing) return null;

  const isBank = editing.kind === "bank_wm";

  const update = (patch: Partial<WatchlistItem>) => {
    useSettingsDraftStore.setState({
      editing: { ...editing, ...patch },
    });
  };

  const handleSubmit = async () => {
    setError("");
    const parsed = watchlistItemSchema.safeParse(editing);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || "请检查输入");
      return;
    }
    const nextItem = parsed.data;
    if (
      items.some(
        (item) => item.code === nextItem.code && item.code !== originalCode,
      )
    ) {
      setError("该代码已经存在，请编辑已有持仓");
      return;
    }
    const next = originalCode
      ? items.map((item) => (item.code === originalCode ? nextItem : item))
      : [...items, nextItem];
    setPending(true);
    try {
      await onSave(next);
      closeDrawer();
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存失败，请重试");
    } finally {
      setPending(false);
    }
  };

  return (
    <Sheet
      open={drawerOpen}
      onOpenChange={(o) => {
        if (!o && !pending) {
          setError("");
          closeDrawer();
        }
      }}
    >
      <SheetContent className="max-sm:data-[side=right]:w-full overflow-y-auto px-5 sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{isBank ? "银行理财" : "基金"}自选</SheetTitle>
        </SheetHeader>
        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor="code">代码</Label>
            <Input
              id="code"
              value={editing.code}
              onChange={(e) => update({ code: e.target.value })}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="name">名称</Label>
            <Input
              id="name"
              value={editing.name}
              onChange={(e) => update({ name: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="shares">份额</Label>
              <Input
                id="shares"
                type="number"
                value={editing.shares}
                onChange={(e) => update({ shares: Number(e.target.value) })}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="cost">成本净值</Label>
              <Input
                id="cost"
                type="number"
                step="0.0001"
                value={editing.cost_nav}
                onChange={(e) => update({ cost_nav: Number(e.target.value) })}
              />
            </div>
          </div>
          {isBank ? (
            <div className="grid gap-2">
              <Label htmlFor="fixed">手动净值</Label>
              <Input
                id="fixed"
                type="number"
                step="0.0001"
                value={editing.fixed_nav ?? editing.cost_nav}
                onChange={(e) => update({ fixed_nav: Number(e.target.value) })}
              />
            </div>
          ) : null}
        </div>
        {isBank ? (
          <div className="grid gap-2">
            <Label htmlFor="maturity">到期日期（可选）</Label>
            <Input
              id="maturity"
              type="date"
              value={editing.maturity_date || ""}
              onChange={(e) =>
                update({ maturity_date: e.target.value || undefined })
              }
            />
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {!isBank && (
          <div className="grid gap-2">
            <Label htmlFor="benchmark">今日大盘 · 估算参考</Label>
            <select
              id="benchmark"
              className="w-full rounded-lg border bg-white p-2 text-sm"
              value={editing.benchmark ?? ""}
              onChange={(e) =>
                update({
                  benchmark: (e.target.value ||
                    undefined) as WatchlistItem["benchmark"],
                })
              }
            >
              <option value="">按基金名称自动匹配</option>
              {ids.map((id) => (
                <option key={id} value={id}>
                  {labels[id]}
                </option>
              ))}
              <option value="none">不按行情估算</option>
            </select>
          </div>
        )}
        <SheetFooter>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => {
              setError("");
              closeDrawer();
            }}
          >
            取消
          </Button>
          <Button disabled={pending} onClick={handleSubmit}>
            {pending ? "保存中…" : "保存"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
