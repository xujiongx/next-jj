import { ids } from "../market/model";
import { z } from "zod";
import { normalizeCode } from "./fund-data";
const date = z.iso.date();
export const watchlistItemSchema = z
  .object({
    benchmark: z.enum([...ids, "none"]).optional(),
    code: z.string().trim().min(1).max(40).transform(normalizeCode),
    name: z.string().trim().min(1, "请输入名称").max(100),
    shares: z.number().finite().nonnegative().max(1e12),
    cost_nav: z.number().finite().positive().max(1e9),
    kind: z.enum(["fund", "bank_wm"]).default("fund"),
    fixed_nav: z.number().finite().positive().max(1e9).optional(),
    maturity_date: date.optional(),
    nav_updated_at: date.optional(),
  })
  .superRefine((item, context) => {
    if (item.kind === "fund" && !/^\d{6}$/.test(item.code))
      context.addIssue({
        code: "custom",
        path: ["code"],
        message: "基金代码必须是 6 位数字",
      });
  });
export const watchlistSchema = z
  .array(watchlistItemSchema)
  .max(200)
  .superRefine((items, context) => {
    const codes = new Set<string>();
    items.forEach((item, index) => {
      if (codes.has(item.code))
        context.addIssue({
          code: "custom",
          path: [index, "code"],
          message: "代码不能重复",
        });
      codes.add(item.code);
    });
  });
