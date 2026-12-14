import { cn } from "@/lib/utils";

/** A-share convention: red up, green down */
export function PnlText({
  value,
  suffix = "",
  className,
}: {
  value: number | null | undefined;
  suffix?: string;
  className?: string;
}) {
  if (value == null) {
    return <span className={cn("text-muted-foreground tabular-nums", className)}>—</span>;
  }
  const up = value > 0;
  const down = value < 0;
  const color = up ? "text-[#ff3b30]" : down ? "text-[#34c759]" : "text-muted-foreground";
  const sign = up ? "+" : "";
  return (
    <span className={cn("tabular-nums font-medium", color, className)}>
      {sign}
      {value}
      {suffix}
    </span>
  );
}