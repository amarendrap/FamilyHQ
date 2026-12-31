CREATE TABLE IF NOT EXISTS daybook_weeks (
  owner_id TEXT NOT NULL,
  week TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  body TEXT NOT NULL,
  PRIMARY KEY (owner_id, week)
);
