CREATE TABLE IF NOT EXISTS travel_items (
 id TEXT PRIMARY KEY,
 audience TEXT NOT NULL CHECK (audience IN ('family','adults')),
 body TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK (revision > 0)
);
