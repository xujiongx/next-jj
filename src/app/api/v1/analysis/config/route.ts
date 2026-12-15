import { protect } from "@/lib/api/protect";
import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api/handler";
import { readJson, writeJson } from "@/lib/storage/json-store";
import type { AnalysisConfig } from "@/types/config";

const defaults: AnalysisConfig = {
  target_allocation: { 基金: 75, 银行理财: 25 },
  alerts: {
    drop_pct: 5,
    drop_lookback: "近1月",
    maturity_days: 14,
    stale_nav_days: 7,
  },
};

const schema = z.object({
  target_allocation: z.object({ 基金: z.number().min(0).max(100), 银行理财: z.number().min(0).max(100) }).refine((v) => Math.abs(v.基金 + v.银行理财 - 100) < 0.001, "目标配比合计应为 100%"),
  alerts: z.object({
    paused:z.boolean().optional(),
    drop_pct: z.number().positive().max(100),
    drop_lookback: z.enum(["近1月", "近3月", "近1年"]),
    maturity_days: z.number().int().min(0).max(365),
    stale_nav_days: z.number().int().min(1).max(365),
  }),
});

async function handleGET() {
  const config = await readJson<AnalysisConfig>("analysis_config.json", defaults);
  return jsonOk(config);
}

async function handlePUT(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("VALIDATION_ERROR", "Invalid JSON body", 400);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return jsonError("VALIDATION_ERROR", "分析配置格式错误", 400, parsed.error.flatten());
  }
  await writeJson("analysis_config.json", parsed.data);
  return jsonOk(parsed.data);
}
export const GET = protect(handleGET);

export const PUT = protect(handlePUT);
