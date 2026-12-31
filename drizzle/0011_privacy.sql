CREATE TABLE IF NOT EXISTS security_preferences (
 owner_id TEXT PRIMARY KEY,
 minutes INTEGER NOT NULL CHECK(minutes IN (1,5,10,15)),
 hide INTEGER NOT NULL CHECK(hide IN (0,1))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS session_labels (
 session_key TEXT PRIMARY KEY REFERENCES vault_sessions(token) ON DELETE CASCADE,
 device TEXT NOT NULL,
 started INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS document_grants (
 id TEXT PRIMARY KEY,
 document_id TEXT NOT NULL,
 record_version TEXT NOT NULL,
 recipient_id TEXT NOT NULL,
 expires INTEGER NOT NULL,
 UNIQUE(document_id,recipient_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS approval_history (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 event TEXT NOT NULL,
 happened INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS approval_owner ON approval_history(owner_id,happened);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS backup_checks (
 backup_id TEXT PRIMARY KEY,
 checked INTEGER NOT NULL,
 ok INTEGER NOT NULL CHECK(ok IN (0,1))
);
