CREATE INDEX IF NOT EXISTS ledger_product_date ON documents(user_id,json_extract(content,'$.code'),json_extract(content,'$.date'),json_extract(content,'$.version')) WHERE name GLOB 'trade:*' OR name GLOB 'ledger:*';
CREATE TABLE IF NOT EXISTS closing_values(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, date TEXT NOT NULL, revision INTEGER NOT NULL, checked INTEGER NOT NULL, content TEXT NOT NULL, PRIMARY KEY(user_id,date));
CREATE TABLE IF NOT EXISTS nav_jobs(code TEXT PRIMARY KEY, checked INTEGER NOT NULL, failures INTEGER NOT NULL DEFAULT 0);
