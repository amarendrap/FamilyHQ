CREATE TABLE IF NOT EXISTS reminder_profiles (
 owner_id TEXT PRIMARY KEY,
 role TEXT NOT NULL,
 revision TEXT NOT NULL,
 body TEXT NOT NULL
);
