CREATE TABLE IF NOT EXISTS planner_drafts (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS planner_owner ON planner_drafts(owner_id, expires);
