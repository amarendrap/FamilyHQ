CREATE TABLE IF NOT EXISTS life_goal_profiles (
  owner_id TEXT PRIMARY KEY NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  body TEXT NOT NULL
);
