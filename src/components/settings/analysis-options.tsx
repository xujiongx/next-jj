"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/http/client";
import type { AnalysisConfig } from "@/types/config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
const url = "/api/v1/analysis/config";
export function AnalysisOptions() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["analysis-config"],
    queryFn: () => api.get<AnalysisConfig>(url),
  });
  const save = useMutation({
    mutationFn: (config: AnalysisConfig) =>
      api.put<AnalysisConfig>(url, config),
    onSuccess: (v) => {
      qc.setQueryData(["analysis-config"], v);
      qc.invalidateQueries({ queryKey: ["analysis-summary"] });
      toast.success("已更新目标与提醒");
    },
    onError: (e) => toast.error(e.message),
  });
  if (!data) return null;
  return (
    <details className="rounded-2xl border bg-white p-4">
      <summary className="cursor-pointer font-semibold">目标配比与提醒</summary>
      <form
        className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4"
        onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          const fund = Number(fields.get("fund"));
          save.mutate({
            target_allocation: { 基金: fund, 银行理财: 100 - fund },
            alerts: {
              ...data.alerts,
              paused: fields.has("paused"),
              drop_pct: Number(fields.get("loss")),
              maturity_days: Number(fields.get("due")),
              stale_nav_days: Number(fields.get("stale")),
            },
          });
        }}
      >
        <label>
          基金占比 %
          <Input
            name="fund"
            type="number"
            step="0.01"
            min={0}
            max={100}
            required
            defaultValue={data.target_allocation.基金}
          />
          其余为银行理财
        </label>
        <label>
          成本亏损阈值 %
          <Input
            name="loss"
            type="number"
            step="0.01"
            min={0.01}
            max={100}
            required
            defaultValue={data.alerts.drop_pct}
          />
        </label>
        <label>
          到期前天数
          <Input
            name="due"
            type="number"
            min={0}
            max={365}
            required
            defaultValue={data.alerts.maturity_days}
          />
        </label>
        <label>
          净值过期天数
          <Input
            name="stale"
            type="number"
            min={1}
            max={365}
            required
            defaultValue={data.alerts.stale_nav_days}
          />
        </label>
        <label>
          <input
            type="checkbox"
            name="paused"
            defaultChecked={data.alerts.paused}
          />{" "}
          暂停提醒
        </label>
        <Button disabled={save.isPending} type="submit">
          保存设置
        </Button>
      </form>
    </details>
  );
}
