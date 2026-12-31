CREATE TABLE IF NOT EXISTS money_items (id TEXT PRIMARY KEY, body TEXT NOT NULL, revision INTEGER NOT NULL CHECK (revision > 0));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS payment_categories (payment_id TEXT PRIMARY KEY, category TEXT NOT NULL);
