CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS members (email TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, uid TEXT UNIQUE, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, module TEXT NOT NULL, data TEXT NOT NULL, updated_at TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS records_module ON records(module);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS activity (id TEXT PRIMARY KEY, module TEXT NOT NULL, action TEXT NOT NULL, occurred_at TEXT NOT NULL, record_id TEXT NOT NULL, amount REAL DEFAULT 0);
