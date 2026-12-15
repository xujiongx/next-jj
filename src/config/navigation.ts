import type { LucideIcon } from "lucide-react";
import { BarChart3, Bot, Activity, LineChart, Settings } from "lucide-react";

export interface NavItem {
  key: string;
  label: string;
  path: string;
  icon: LucideIcon;
  description?: string;
}

/** Mirrors jjcode `layout.MENU` for mental mapping between Python and Next admin. */
export const ADMIN_NAV: NavItem[] = [
  {
    key: "market",
    label: "今日大盘",
    path: "/market",
    icon: Activity,
  },
  {
    key: "stats",
    label: "收益统计",
    path: "/",
    icon: LineChart,
    description: "组合汇总、持仓明细与走势",
  },
  {
    key: "analysis",
    label: "分析与提醒",
    path: "/analysis",
    icon: BarChart3,
    description: "配比、贡献度与阈值提醒",
  },
  {
    key: "assistant",
    label: "AI 助手",
    path: "/assistant",
    icon: Bot,
    description: "基于持仓上下文的投资建议",
  },
  {
    key: "settings",
    label: "系统设置",
    path: "/settings",
    icon: Settings,
    description: "维护自选基金与银行理财",
  },
];
