import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { metrics, type Day } from "@/lib/portfolio/performance";
export function Performance({ days }: { days: Day[] }) {
  const result = metrics(days);
  const pct = (x: number | null) =>
    x === null ? "—" : (x * 100).toFixed(2) + "%";
  return (
    <div className="space-y-2">
      <p>
        时间加权收益 {pct(result.rate)} · 最大回撤 {pct(result.drop)} ·
        资金加权年化 {pct(result.irr)}
      </p>
      <p className="text-xs text-slate-500">
        按收盘发生资金流计算。缺少估值、期初无本金或年化结果不唯一时，对应指标显示
        —。
      </p>
      {result.curve.length > 1 && (
        <div className="h-44">
          <ResponsiveContainer>
            <LineChart data={result.curve}>
              <XAxis dataKey="date" minTickGap={32} fontSize={11} />
              <YAxis width={52} fontSize={11} unit="%" />
              <Tooltip />
              <Line
                type="linear"
                dataKey="累计收益率"
                stroke="#0071e3"
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
