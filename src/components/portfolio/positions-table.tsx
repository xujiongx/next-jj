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
    return (
      <p className="text-sm text-muted-foreground">暂无{title}持仓</p>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--admin-line)] bg-[var(--admin-card)]">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>名称</TableHead>
            <TableHead className="hidden sm:table-cell">代码</TableHead>
            <TableHead className="text-right">市值</TableHead>
            <TableHead className="text-right">浮动盈亏</TableHead>
            <TableHead className="text-right">收益率</TableHead>
            <TableHead className="hidden md:table-cell text-right">日涨跌</TableHead>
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
                {row.市值?.toLocaleString("zh-CN", { minimumFractionDigits: 2 }) ?? "—"}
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