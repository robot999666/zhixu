CREATE TABLE room_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id TEXT NOT NULL,
  turn INTEGER NOT NULL,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('text', 'quick', 'sticker', 'nudge')),
  text TEXT NOT NULL,
  quick_id TEXT,
  sticker_id TEXT,
  target_user_id TEXT,
  request_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (room_id, user_id, request_id),
  FOREIGN KEY (room_id, user_id) REFERENCES members(room_id, user_id) ON DELETE CASCADE
);

CREATE INDEX room_comments_by_room ON room_comments (room_id, id);
CREATE INDEX room_comments_by_turn ON room_comments (room_id, turn, id);

PRAGMA user_version = 4;
