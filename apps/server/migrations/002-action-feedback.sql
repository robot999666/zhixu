ALTER TABLE actions ADD COLUMN feedback_kind TEXT CHECK (feedback_kind IN ('applied', 'no_effect', 'skipped'));
ALTER TABLE actions ADD COLUMN feedback_text TEXT CHECK ((feedback_kind IS NULL) = (feedback_text IS NULL));

PRAGMA user_version = 2;
