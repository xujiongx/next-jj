"use client";
import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/http/client";
import { day } from "@/lib/market/model";
import {
  active,
  opening,
  report,
  labels,
  replay,
  matches,
  shift,
  type EventRow,
  type Book,
} from "@/lib/portfolio/ledger";
import type { PortfolioSnapshot } from "@/types/portfolio";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetHeader,
} from "@/components/ui/sheet";
import { toast } from "sonner";
import { Performance } from "./performance";

const url = "/api/v1/watchlist";
const money = (n: number | null) =>
  n === null
    ? "—"
    : n.toLocaleString("zh-CN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
function download(name: string, data: unknown) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function LedgerPanel({ snap }: { snap: PortfolioSnapshot }) {
  const q = useQuery({
    queryKey: ["ledger"],
    queryFn: () => api.get<Book>(url + "?ledger=1"),
  });
  const [today] = useState(() => day(Date.now()));
  const [mode, setMode] = useState("");
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (body: unknown) => api.post(url, body),
    onSuccess: async () => {
      setMode("");
      toast.success("账本已更新");
      await Promise.all(
        [
          "ledger",
          "watchlist",
          "portfolio",
          "analysis-summary",
          "asset-snapshots",
        ].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      );
    },
    onError: (e) => toast.error(e.message),
  });
  if (q.isError)
    return <Button onClick={() => q.refetch()}>账本加载失败，重试</Button>;
  if (!q.data) return <p>正在读取账本…</p>;
  const book = q.data,
    base = opening(book.events);
  return (
    <section
      id="ledger"
      className="space-y-4 rounded-2xl border bg-white p-4 text-sm tabular-nums [overflow-wrap:anywhere] sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">个人收益</h2>
        <div className="flex flex-wrap gap-2">
          {["收益说明", "交易明细", "期初核对", "记一笔"].map((m) => (
            <Button
              size="sm"
              key={m}
              disabled={
                !book.items.length && ["期初核对", "记一笔"].includes(m)
              }
              variant={m === "记一笔" ? "default" : "outline"}
              onClick={() => setMode(m)}
            >
              {m}
            </Button>
          ))}
        </div>
      </div>
      {base ? (
        <Summary
          key={base.version}
          book={book}
          snap={snap}
          today={today}
          start={shift(base.date, 1)}
        />
      ) : (
        <p className="text-muted-foreground">
          选择可核对的期初收盘日，开始统计区间收益。此前的买卖可在交易明细中查看。
        </p>
      )}
      <Sheet
        open={!!mode}
        onOpenChange={(o) => {
          if (!o && !save.isPending) setMode("");
        }}
      >
        <SheetContent className="overflow-y-auto px-4 pb-8 max-sm:data-[side=right]:w-full sm:data-[side=right]:max-w-xl">
          <SheetHeader>
            <SheetTitle>{mode}</SheetTitle>
          </SheetHeader>
          {mode === "收益说明" ? (
            <div className="space-y-3">
              <p>
                持仓市值 = 份额 × 最新净值，不含卖出后的现金。浮动盈亏 = 市值 −
                剩余成本，除以剩余成本得持仓浮动收益率。
              </p>
              <p>
                区间盈亏 = 期末市值 − 期初市值 − 买入实付 + 卖出到账 + 分红 −
                独立费用。成交手续费已含在实付和到账中。
              </p>
              <p>
                估算日盈亏按最新公布涨跌推算，实际结果请查看账本。加载于{" "}
                {new Date(snap.loadedAt).toLocaleString("zh-CN")}
              </p>
              {snap.rows.map((r) => (
                <p key={r.代码}>
                  {r.名称} · {r.份额} 份 × {r.最新净值 ?? "待更新"} ·{" "}
                  {r.净值日期 ?? "日期未知"} ·{" "}
                  {r.份额 === 0
                    ? "已清仓"
                    : r.估算日盈亏 === null
                      ? "日盈亏待更新"
                      : money(r.估算日盈亏) + " 元"}
                </p>
              ))}
            </div>
          ) : (
            mode && (
              <Editor
                key={book.version + mode}
                book={book}
                mode={mode}
                today={today}
                pending={save.isPending}
                submit={(body) =>
                  save.mutate({ ...body, version: book.version })
                }
              />
            )
          )}
        </SheetContent>
      </Sheet>
    </section>
  );
}

function Editor({
  book,
  mode,
  today,
  pending,
  submit,
}: {
  book: Book;
  mode: string;
  today: string;
  pending: boolean;
  submit: (payload: object) => void;
}) {
  const [date, setDate] = useState(today),
    [code, setCode] = useState(book.items[0]?.code),
    [side, setSide] = useState("nav"),
    [filter, setFilter] = useState(""),
    [page, setPage] = useState(0);
  const [value, setValue] = useState(""),
    [nav, setNav] = useState("");
  const [items, setItems] = useState(() =>
    book.items.map((i) => ({
      ...i,
      fixed_nav: undefined as number | undefined,
    })),
  );
  if (mode === "交易明细") {
    const base = opening(book.events);
    const valid = active(book.events);
    const cancelled = new Set(
      book.events.flatMap((e) => (e.side === "reverse" ? [e.target] : [])),
    );
    const rows = book.events
      .filter((e) =>
        [e.date, labels[e.side], "code" in e ? e.code + e.name : ""]
          .join(" ")
          .includes(filter.trim()),
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.version - a.version);
    return (
      <div className="space-y-3 text-sm">
        <Input
          placeholder="日期、名称、代码或类型"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setPage(0);
          }}
        />
        <div className="flex items-center justify-between">
          共 {rows.length} 笔
          <Button variant="outline" onClick={() => download("流水", rows)}>
            导出筛选结果
          </Button>
          <Button
            variant="outline"
            onClick={() => download("持仓与账本", book)}
          >
            备份
          </Button>
        </div>
        {rows.slice(page * 10, page * 10 + 10).map((e) => (
          <details
            className="border-b py-2 [overflow-wrap:anywhere]"
            key={e.version}
          >
            <summary className="cursor-pointer">
              {e.date} · {labels[e.side]} {"code" in e ? e.name : ""}{" "}
              {cancelled.has(e.version) && "（已冲正）"}
              <p className="pl-4 text-slate-500">
                #{e.version}{" "}
                {"cash" in e
                  ? e.quantity +
                    " 份 · ¥" +
                    money(e.cash) +
                    (e.profit !== null ? " · 原始盈亏 " + money(e.profit) : "")
                  : "value" in e
                    ? e.side === "nav"
                      ? "净值 " + e.nav
                      : "¥" + money(e.value)
                    : "target" in e
                      ? "关联 #" + e.target
                      : e.items.length + " 项"}
              </p>
            </summary>
            <div className="space-y-2 bg-slate-50 p-3">
              {e.recorded && (
                <p>记录于 {new Date(e.recorded).toLocaleString("zh-CN")}</p>
              )}
              {"code" in e && (
                <p>
                  {e.code}{" "}
                  {"fee" in e &&
                    " · 成交净值 " +
                      e.nav +
                      " · 手续费 " +
                      money(e.fee) +
                      " · 原始余额 " +
                      e.balance}
                </p>
              )}
              {"items" in e &&
                e.items.map((i) => (
                  <p key={i.code}>
                    {i.name} · {i.shares} 份 · 成本 {i.cost_nav} · 净值{" "}
                    {i.fixed_nav ?? "—"}
                  </p>
                ))}
              {"code" in e &&
                base &&
                e.date > base.date &&
                valid.includes(e) && (
                  <Button
                    disabled={pending}
                    variant="outline"
                    onClick={() => {
                      if (
                        confirm(
                          "冲正这笔记录并重新计算后续持仓？原始流水会保留。",
                        )
                      )
                        submit({
                          side: "reverse",
                          date: today,
                          target: e.version,
                        });
                    }}
                  >
                    冲正此笔
                  </Button>
                )}
            </div>
          </details>
        ))}
        <div className="flex justify-between">
          <Button disabled={!page} onClick={() => setPage(page - 1)}>
            上一页
          </Button>
          {page + 1}
          <Button
            disabled={(page + 1) * 10 >= rows.length}
            onClick={() => setPage(page + 1)}
          >
            下一页
          </Button>
        </div>
      </div>
    );
  }
  const initial = mode === "期初核对";
  const base: EventRow = {
    side: "opening",
    date,
    items,
    version: book.version,
  };
  let warning = "";
  if (initial) {
    try {
      if (!matches(replay(base, book.events).items, book.items))
        warning = "重算余额与当前持仓不符，请核对份额和平均成本。";
    } catch (e) {
      warning = (e as Error).message;
    }
  }
  return (
    <form
      className="space-y-4 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        if (initial) {
          if (confirm("确认使用这天收盘后的余额作为新起点？历史记录会保留。"))
            submit(base);
        } else
          submit({
            side,
            date,
            code,
            value: side === "nav" ? Number(nav) : Number(value),
            nav: ["nav", "reinvest"].includes(side) ? Number(nav) : 1,
          });
      }}
    >
      <label>
        {initial ? "期初收盘日" : "确认日期"}
        <Input
          type="date"
          required
          max={today}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      {initial ? (
        <>
          <p>
            请填写当天收盘后的份额、平均成本和净值。默认带入当前份额及成本，之后的买卖将按确认日重算。只在余额一致时启用。
          </p>
          {items.map((i, k) => (
            <fieldset
              key={i.code}
              className="grid grid-cols-3 gap-2 rounded-lg border p-3"
            >
              <legend>
                {i.name} · {i.code}
              </legend>
              {(["shares", "cost_nav", "fixed_nav"] as const).map((key, j) => (
                <label key={key}>
                  {["份额", "平均成本", "收盘净值"][j]}
                  <Input
                    type="number"
                    min={key === "shares" ? 0 : 0.0000000001}
                    required={key !== "fixed_nav" || !!i.shares}
                    step="any"
                    defaultValue={i[key]}
                    onChange={(e) =>
                      setItems(
                        items.map((a, n) =>
                          n === k
                            ? {
                                ...a,
                                [key]: e.target.value
                                  ? Number(e.target.value)
                                  : undefined,
                              }
                            : a,
                        ),
                      )
                    }
                  />
                </label>
              ))}
            </fieldset>
          ))}
          <p role="status">{warning || "份额与成本一致，请再确认收盘净值。"}</p>
        </>
      ) : (
        <>
          <select
            aria-label="产品"
            className="w-full rounded-lg border p-2"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          >
            {book.items.map((i) => (
              <option key={i.code} value={i.code}>
                {i.name} · {i.code}
              </option>
            ))}
          </select>
          <select
            aria-label="类型"
            className="w-full rounded-lg border p-2"
            value={side}
            onChange={(e) => setSide(e.target.value)}
          >
            {(["nav", "dividend", "fee", "reinvest"] as const).map((k) => (
              <option value={k} key={k}>
                {labels[k]}
              </option>
            ))}
          </select>
          {side !== "nav" && (
            <label>
              金额（元）
              <Input
                required
                type="number"
                step="0.01"
                min="0.01"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </label>
          )}
          {["nav", "reinvest"].includes(side) && (
            <label>
              净值
              <Input
                required
                type="number"
                step="any"
                min="0.00000001"
                value={nav}
                onChange={(e) => setNav(e.target.value)}
              />
            </label>
          )}
          <p>
            买卖请在系统设置中记录。独立费用不含已计入买卖的手续费。红利再投自动同时记入分红和买入。
          </p>
        </>
      )}
      <Button disabled={!!warning || pending} type="submit">
        {initial ? "确认期初" : "保存记录"}
      </Button>
    </form>
  );
}
function Summary({
  book,
  snap,
  start,
  today,
}: {
  book: Book;
  snap: PortfolioSnapshot;
  start: string;
  today: string;
}) {
  const [from, setFrom] = useState(
      start > today.slice(0, 7) + "-01" ? start : today.slice(0, 7) + "-01",
    ),
    [to, setTo] = useState(today),
    [selected, setSelected] = useState("");
  const result = useMemo(() => {
    try {
      return report(book.events, snap.navMap ?? {}, from, to);
    } catch {
      return { error: "流水无法重算，请核对期初和原始记录" };
    }
  }, [book, snap, from, to]);
  const days = "days" in result ? result.days : undefined,
    total = "total" in result ? result.total : undefined;
  const detail = days?.find((d) => d.start === selected) ?? total;
  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">
        期初收盘日 {shift(start, -1)} · 按确认日统计，人民币
      </p>
      <div className="flex flex-wrap gap-2">
        {Object.entries({
          今日: today,
          本月: today.slice(0, 7) + "-01",
          今年: today.slice(0, 4) + "-01",
          期初以来: start,
        }).map(([name, date]) => (
          <Button
            key={name}
            size="sm"
            variant={from === date && to === today ? "default" : "outline"}
            onClick={() => {
              setFrom(date);
              setTo(today);
              setSelected("");
            }}
          >
            {name}
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label>
          起始日
          <Input
            type="date"
            value={from}
            max={today}
            onChange={(e) => {
              setFrom(e.target.value);
              setSelected("");
            }}
          />
        </label>
        <label>
          截止日
          <Input
            type="date"
            value={to}
            max={today}
            onChange={(e) => {
              setTo(e.target.value);
              setSelected("");
            }}
          />
        </label>
      </div>
      {result.error ? (
        <p role="status" className="text-amber-800">
          {result.error}
        </p>
      ) : (
        days &&
        total &&
        detail && (
          <>
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-4">
              {Object.entries({
                区间盈亏: total.pnl,
                已实现卖出盈亏: total.realized,
                期初市值: total.a,
                期末市值: total.b,
                净投入: total.net,
                买入实付: total.buy,
                卖出到账: total.sell,
                分红及付息: total.dividend,
              }).map(([k, v]) => (
                <div key={k}>
                  <p className="text-xs text-slate-500">{k}</p>
                  <strong className="text-base">{money(v)}</strong>
                </div>
              ))}
            </div>
            <p>
              独立费用 {money(total.fee)} ·{" "}
              {total.missing.length
                ? "缺少区间边界净值 " + total.missing.join("、")
                : total.delta
                  ? "交叉核对差额 " + money(total.delta)
                  : "区间收支与浮盈变化一致"}{" "}
              · 日明细覆盖 {days.filter((d) => d.pnl !== null).length}/
              {days.length} 天
            </p>
            <Performance days={days} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>收益日历</strong>
              <Button
                size="sm"
                variant="outline"
                onClick={() => download(from + "至" + to, result)}
              >
                导出区间报表
              </Button>
            </div>
            <div className="max-h-80 overflow-auto">
              {Array.from(new Set(days.map((d) => d.start.slice(0, 7)))).map(
                (month) => {
                  const group = days.filter((d) => d.start.startsWith(month));
                  return (
                    <div key={month} className="mb-4">
                      <p className="py-2 font-medium">{month}</p>
                      <div className="grid grid-cols-7 gap-1 text-center text-xs">
                        {"一二三四五六日".split("").map((w) => (
                          <span key={w}>{w}</span>
                        ))}
                        {group.map((d, i) => (
                          <button
                            key={d.start}
                            style={
                              i
                                ? {}
                                : {
                                    gridColumnStart:
                                      ((new Date(d.start).getUTCDay() + 6) %
                                        7) +
                                      1,
                                  }
                            }
                            className={
                              "min-h-12 rounded-md p-1 aria-pressed:ring-2 aria-pressed:ring-blue-600 " +
                              (d.pnl === null
                                ? "bg-slate-50 text-slate-500"
                                : d.pnl > 0
                                  ? "bg-red-50 text-red-700"
                                  : d.pnl < 0
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-slate-100")
                            }
                            aria-pressed={d.start === selected}
                            onClick={() =>
                              setSelected(d.start === selected ? "" : d.start)
                            }
                          >
                            {d.start.slice(8)}
                            <br />
                            {d.pnl === null
                              ? "缺值"
                              : d.closed
                                ? "周末"
                                : d.pnl === 0
                                  ? "持平"
                                  : money(d.pnl)}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                },
              )}
            </div>
            <strong>
              {detail === total ? "区间贡献" : detail.start + " 明细"} ·{" "}
              {money(detail.pnl)} 元
            </strong>
            {detail !== total && (
              <p>
                前值 {money(detail.a)} · 收盘 {money(detail.b)} · 净投入{" "}
                {money(detail.net)}{" "}
                <Button variant="link" onClick={() => setSelected("")}>
                  查看全期
                </Button>
              </p>
            )}
            {detail.parts.map((p) => (
              <details key={p.code} className="border-t py-2">
                <summary className="cursor-pointer">
                  {p.name} ·{" "}
                  {p.pnl === null ? "缺少净值" : money(p.pnl) + " 元"}
                </summary>
                <p>
                  期初 {money(p.a)} → 期末 {money(p.b)} · 买入 {money(p.buy)} ·
                  卖出 {money(p.sell)} · 分红 {money(p.dividend)} · 独立费用{" "}
                  {money(p.fee)}
                </p>
                {detail.rows.map((r) =>
                  "code" in r && r.code === p.code ? (
                    <p key={r.version}>
                      {r.date} · #{r.version} {labels[r.side]}{" "}
                      {"cash" in r
                        ? money(r.cash)
                        : r.side === "nav"
                          ? r.nav
                          : money(r.value)}
                    </p>
                  ) : null,
                )}
              </details>
            ))}
          </>
        )
      )}
    </div>
  );
}
