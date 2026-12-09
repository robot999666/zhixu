ALTER TABLE rooms ADD COLUMN default_subtitle TEXT NOT NULL DEFAULT '未署名';
ALTER TABLE rooms ADD COLUMN script_selected_at INTEGER;

ALTER TABLE members ADD COLUMN title_suffix TEXT;
ALTER TABLE members ADD COLUMN hidden_at INTEGER;

ALTER TABLE turns ADD COLUMN state_json TEXT;

CREATE INDEX rooms_by_selectable ON rooms (phase, script_selected_at, updated_at);
CREATE INDEX members_visible ON members (user_id, hidden_at, room_id);

PRAGMA user_version = 5;
