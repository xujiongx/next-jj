"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import type { NavPoint, WatchlistItem } from "@/types/portfolio";
import { useMemo } from "react";
import { periodSlice } from "@/lib/portfolio/period";
import { normalizeCode } from "@/lib/portfolio/fund-data";

export function PortfolioTrendChart({
  items,
  codes,
  navMap,
}: {
  items: WatchlistItem[];
  codes: string[];
  navMap: Record<string, NavPoint[]>;
}) {
  const data = useMemo(() => {
    const selected = items.filter((i) => codes.includes(i.code));
    if (selected.length === 0) return [];
    const series = selected
      .map((item) => ({
        item,
        points: periodSlice(navMap[normalizeCode(item.code)] ?? [], "近1年"),
      }))
      .filter((s) => s.points.length > 0);
    if (series.length === 0) return [];

    const dateSet = new Set<string>();
    for (const s of series) {
      for (const p of s.points) dateSet.add(p.date);
    }
    const dates = [...dateSet].sort();

    return dates.map((date) => {
      const row: Record<string, string | number|null> = { date };
      for (const s of series) {
        const base = s.points[0]?.nav ?? 1;
        const point = s.points.find((p) => p.date === date);
        const nav = point?.nav;
        row[s.item.code] = nav==null?null:Number(((nav / base) * 100).toFixed(2));
      }
      return row;
    });
  }, [items, codes, navMap]);

  if (data.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">
        请先刷新净值并选择基金；需要至少一条历史净值序列
      </p>
    );
  }

  const colors = ["#0071e3", "#ff9500", "#34c759", "#af52de", "#ff3b30"];

  return (
    <div className="h-[320px] w-full">
      <p className="text-xs text-muted-foreground">{data[0].date} 至 {data.at(-1)?.date} · 按可用净值展示，缺值处断开</p>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e5ea" />
          <XAxis dataKey="date" tick={{ fontSize: 11 }} />
          <YAxis tick={{ fontSize: 11 }} domain={["auto", "auto"]} />
          <Tooltip />
          {codes.map((code, i) => (
            <Line
              key={code}
              type="monotone"
              dataKey={code}
              stroke={colors[i % colors.length]}
              dot={false}
              strokeWidth={2}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}