CREATE TABLE IF NOT EXISTS health_profiles (
 owner_id TEXT PRIMARY KEY,
 revision TEXT NOT NULL,
 body TEXT NOT NULL,
 signals TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS health_shares (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 recipient_id TEXT NOT NULL,
 expires INTEGER NOT NULL,
 body TEXT NOT NULL,
 UNIQUE(owner_id,recipient_id),
 CHECK(owner_id <> recipient_id)
);
