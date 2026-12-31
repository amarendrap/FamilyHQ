CREATE TABLE IF NOT EXISTS care_items (
 id TEXT PRIMARY KEY,
 body TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK (revision > 0)
);
