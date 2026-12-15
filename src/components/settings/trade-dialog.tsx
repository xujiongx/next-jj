"use client";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePortfolio } from "@/hooks/use-portfolio";
import { day } from "@/lib/market/model";
import { calculate, tradeSchema, type Trade } from "@/lib/portfolio/trade";
import type { WatchlistItem } from "@/types/portfolio";

export type Selection = {
  item: WatchlistItem;
  side: Trade["side"];
  version: number;
};
export function TradeDialog({
  item,
  side,
  version,
  close,
  save,
  pending,
}: Selection & {
  close: () => void;
  save: (t: Trade) => void;
  pending: boolean;
}) {
  const buy = side === "buy",
    label = buy ? "买入" : "卖出";
  const row = usePortfolio().data?.rows.find((r) => r.代码 === item.code);
  const reference = item.fixed_nav ?? row?.最新净值;
  const [nav, setNav] = useState<string>();
  const [fee, setFee] = useState("");
  const [value, setValue] = useState("");
  const [unit, setUnit] = useState<Trade["unit"]>(buy ? "amount" : "shares");
  const [today] = useState(() => day(Date.now()));
  const [date, setDate] = useState(today);
  const parsed = tradeSchema.safeParse({
    code: item.code,
    version,
    side,
    unit,
    date,
    value: Number(value),
    nav: Number(nav ?? item.fixed_nav),
    fee: Number(fee),
  });
  const result = parsed.success
    ? calculate(item, parsed.data)
    : "请填写有效的日期、成交净值、数量和手续费";
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-auto sm:max-w-md"
        showCloseButton={!pending}
      >
        <div className="space-y-1 pr-6">
          <DialogTitle>快速{label}</DialogTitle>
          <DialogDescription className="break-all">
            {item.name} · {item.code}　持有 {item.shares} 份
          </DialogDescription>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!pending && parsed.success && typeof result !== "string")
              save(parsed.data);
          }}
        >
          <fieldset disabled={pending} className="grid min-w-0 gap-4">
            {buy && (
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
                {(["amount", "shares"] as const).map((u) => (
                  <Button
                    type="button"
                    key={u}
                    aria-pressed={unit === u}
                    variant={unit === u ? "outline" : "ghost"}
                    onClick={() => {
                      if (u !== unit) {
                        setUnit(u);
                        setValue("");
                      }
                    }}
                  >
                    {u === "amount" ? "按金额" : "按份额"}
                  </Button>
                ))}
              </div>
            )}
            <label className="grid gap-1">
              {unit === "amount" ? "实付总额（元，含手续费）" : label + "份额"}
              <Input
                autoFocus
                type="number"
                step="any"
                inputMode="decimal"
                placeholder="0.00"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </label>
            {!buy && (
              <div className="-mt-2 grid grid-cols-3 gap-2">
                {[4, 2, 1].map((n) => (
                  <Button
                    type="button"
                    key={n}
                    variant="outline"
                    onClick={() =>
                      setValue(
                        String(
                          n === 1
                            ? item.shares
                            : Number((item.shares / n).toFixed(8)),
                        ),
                      )
                    }
                  >
                    {n === 1 ? "全部" : "1/" + n}
                  </Button>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1">
                成交净值
                <Input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={nav ?? item.fixed_nav ?? ""}
                  onChange={(e) => setNav(e.target.value)}
                />
              </label>
              <label className="grid gap-1">
                手续费（元）
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  placeholder="0.00"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                />
              </label>
            </div>
            {reference != null && (
              <button
                type="button"
                className="-mt-2 text-left text-xs text-blue-700"
                onClick={() => setNav(String(reference))}
              >
                使用参考净值 {reference}（
                {item.nav_updated_at ?? row?.净值日期 ?? "手动录入"}）
              </button>
            )}
            <label className="grid gap-1">
              成交日期
              <Input
                type="date"
                max={today}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <div
              aria-live="polite"
              className="space-y-1 rounded-xl bg-muted/60 p-3 tabular-nums break-all"
            >
              {typeof result === "string" ? (
                <p className="text-muted-foreground">
                  {value ? result : "填写后可预览持仓变化"}
                </p>
              ) : (
                <>
                  <p className="flex justify-between">
                    {buy ? "实付" : "到账"}
                    <strong>¥ {result.cash.toFixed(2)}</strong>
                  </p>
                  <p>
                    {label} {result.quantity} 份 · 剩余持仓 {result.balance} 份
                  </p>
                  <p>
                    {result.balance
                      ? "交易后成本净值 " + Number(result.cost.toFixed(8))
                      : "清仓后保留在自选中"}
                  </p>
                  {result.profit !== null && (
                    <p>本次已实现盈亏 ¥ {result.profit.toFixed(2)}</p>
                  )}
                </>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              仅记录已成交的买卖，按录入顺序更新当前持仓，不会下单或回算历史快照。
            </p>
            <Button
              type="submit"
              disabled={pending || typeof result === "string"}
            >
              {pending ? "保存中…" : "确认记录" + label}
            </Button>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}
