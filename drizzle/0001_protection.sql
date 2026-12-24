CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, record_id TEXT NOT NULL, module TEXT NOT NULL, title TEXT NOT NULL, paid_on TEXT NOT NULL, cents INTEGER NOT NULL, origin TEXT NOT NULL, reason TEXT NOT NULL, actor TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS payments_by_day ON payments(paid_on);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS changes (id TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, area TEXT NOT NULL, target TEXT NOT NULL, happened TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS vault_config (id INTEGER PRIMARY KEY, salt TEXT NOT NULL, verifier TEXT NOT NULL, recovery TEXT NOT NULL, failures INTEGER NOT NULL DEFAULT 0, blocked INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS vault_sessions (token TEXT PRIMARY KEY, uid TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS backups (id TEXT PRIMARY KEY, kind TEXT NOT NULL, day TEXT NOT NULL, stamp TEXT NOT NULL, items INTEGER NOT NULL, files INTEGER NOT NULL, obj TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS write_guards (ok INTEGER NOT NULL CHECK(ok=1));
