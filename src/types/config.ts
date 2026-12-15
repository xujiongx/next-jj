export interface AnalysisConfig {
  target_allocation: Record<string, number>;
  alerts: {
    paused?:boolean;
    drop_pct: number;
    drop_lookback: string;
    maturity_days: number;
    stale_nav_days: number;
  };
}

export interface AiProviderConfig {
  id: string;
  label: string;
  base_url: string;
  api_key?: string;
  models: string[];
  user_agent?: string;
}

export interface AiConfig {
  active_provider: string;
  active_model: string;
  providers: Record<string, Omit<AiProviderConfig, "id"> & { api_key?: string }>;
}

export interface AssetSnapshot {
  date: string;
  total_value: number;
  fund_value: number;
  bank_value: number;
}