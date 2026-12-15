import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({
  title,
  value,
  hint,
  className,
}: {
  title: string;
  value: React.ReactNode;
  hint?: string;
  className?: string;
}) {
  return (
    <Card className={cn("min-w-0 max-sm:gap-1 max-sm:py-3 rounded-2xl border-[var(--admin-line)] shadow-sm", className)}>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-[var(--admin-muted)]">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-base sm:text-2xl [overflow-wrap:anywhere] font-semibold tracking-tight tabular-nums">
          {value}
        </div>
        {hint ? (
          <p className="mt-1 [overflow-wrap:anywhere] text-xs text-muted-foreground">{hint}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}