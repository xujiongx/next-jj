export type WatchlistKind = "fund" | "bank_wm";

export interface WatchlistItem {
  benchmark?: import("@/lib/market/model").Id | "none";
  code: string;
  name: string;
  shares: number;
  cost_nav: number;
  kind?: WatchlistKind;
  fixed_nav?: number;
  maturity_date?: string;
  nav_updated_at?: string;
}

export interface PositionRow {
  类目: "基金" | "银行理财";
  代码: string;
  名称: string;
  份额: number;
  成本净值: number;
  最新净值: number | null;
  市值: number | null;
  浮动盈亏: number | null;
  收益率: number | null;
  日涨跌: number | null;
  估算日盈亏: number | null;
  净值日期?: string | null;
  近1月?: number | null;
  近3月?: number | null;
  近1年?: number | null;
}

export interface PortfolioTotals {
  总市值: number | null;
  总成本: number | null;
  浮动盈亏: number | null;
  收益率: number | null;
  估算日盈亏: number | null;
}

export interface PortfolioSnapshot {
  items: WatchlistItem[];
  rows: PositionRow[];
  fundRows: PositionRow[];
  bankRows: PositionRow[];
  totals: PortfolioTotals;
  fundTotals: PortfolioTotals;
  bankTotals: PortfolioTotals;
  navMap?: Record<string, NavPoint[]>;
  errors: string[];
  loadedAt: number;
}

export interface NavPoint {
  date: string;
  nav: number;
  dailyReturnPct?: number;
}

export interface ChartSeries {
  code: string;
  label: string;
  points: NavPoint[];
}