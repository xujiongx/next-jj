CREATE TABLE IF NOT EXISTS fund_nav_cache (
  fund_code TEXT PRIMARY KEY,
  points_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);