CREATE TABLE IF NOT EXISTS board_items (
 id TEXT PRIMARY KEY,
 revision INTEGER NOT NULL CHECK (revision > 0),
 body TEXT NOT NULL
);
