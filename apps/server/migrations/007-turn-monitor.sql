CREATE TABLE IF NOT EXISTS turn_monitor (
  room_id TEXT NOT NULL,
  turn INTEGER NOT NULL,
  summary TEXT NOT NULL,
  PRIMARY KEY (room_id, turn),
  FOREIGN KEY (room_id, turn) REFERENCES turns(room_id, turn) ON DELETE CASCADE
);
PRAGMA user_version = 7;
