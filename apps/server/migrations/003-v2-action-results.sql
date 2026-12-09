ALTER TABLE actions ADD COLUMN confirmed INTEGER NOT NULL DEFAULT 0 CHECK (confirmed IN (0, 1));
ALTER TABLE actions ADD COLUMN result_json TEXT;

PRAGMA user_version = 3;
