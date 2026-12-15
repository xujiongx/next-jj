import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PnlText } from "@/components/admin/pnl-text";
import type { PositionRow } from "@/types/portfolio";

export function PositionsTable({
  rows,
  title,
}: {
  rows: PositionRow[];
  title: string;
}) {
  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">暂无{title}持仓</p>;
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
      <div className="divide-y text-sm tabular-nums [overflow-wrap:anywhere] md:hidden">
        {rows.map((r) => (
          <details key={r.代码} className="group p-3">
            <summary className="list-none cursor-pointer">
              <span className="flex items-center justify-between gap-2">
                <strong>{r.名称}</strong>
                <span className="max-w-[40%] shrink-0 text-xs text-slate-500">
                  {r.代码}{" "}
                  <span className="inline-block group-open:rotate-180">⌄</span>
                </span>
              </span>
              <span className="mt-2 grid grid-cols-[1.3fr_1fr_1fr] gap-1">
                <span>
                  <small className="block text-slate-500">市值（元）</small>
                  {r.市值?.toLocaleString("zh-CN", {
                    minimumFractionDigits: 2,
                  }) ?? "—"}
                </span>
                <span className="text-right">
                  <small className="block text-slate-500">浮动盈亏</small>
                  <PnlText value={r.浮动盈亏} />
                </span>
                <span className="text-right">
                  <small className="block text-slate-500">收益率</small>
                  <PnlText value={r.收益率} suffix="%" />
                </span>
              </span>
            </summary>
            <dl className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
              {Object.entries({
                份额: r.份额,
                成本净值: r.成本净值,
                最新净值: r.最新净值,
                净值日期: r.净值日期,
                日涨跌: <PnlText value={r.日涨跌} suffix="%" />,
                估算日盈亏: <PnlText value={r.估算日盈亏} />,
              }).map(([name, value]) => (
                <div key={name}>
                  <dt className="text-slate-500">{name}</dt>
                  <dd>{value ?? "—"}</dd>
                </div>
              ))}
            </dl>
          </details>
        ))}
      </div>
      <Table className="hidden md:table">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>名称</TableHead>
            <TableHead className="hidden sm:table-cell">代码</TableHead>
            <TableHead className="text-right">市值</TableHead>
            <TableHead className="text-right">浮动盈亏</TableHead>
            <TableHead className="text-right">收益率</TableHead>
            <TableHead className="hidden md:table-cell text-right">
              日涨跌
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={`${row.类目}-${row.代码}`}>
              <TableCell className="max-w-[180px] truncate font-medium">
                {row.名称}
              </TableCell>
              <TableCell className="hidden sm:table-cell text-muted-foreground">
                {row.代码}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {row.市值?.toLocaleString("zh-CN", {
                  minimumFractionDigits: 2,
                }) ?? "—"}
              </TableCell>
              <TableCell className="text-right">
                <PnlText value={row.浮动盈亏} />
              </TableCell>
              <TableCell className="text-right">
                <PnlText value={row.收益率} suffix="%" />
              </TableCell>
              <TableCell className="hidden md:table-cell text-right">
                <PnlText value={row.日涨跌} suffix="%" />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
