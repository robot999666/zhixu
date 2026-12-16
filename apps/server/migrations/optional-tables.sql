-- Additive extensions. Keep the v1.3 core schema readable during rollback.
CREATE TABLE IF NOT EXISTS turn_monitor (
  room_id TEXT NOT NULL,
  turn INTEGER NOT NULL,
  summary TEXT NOT NULL,
  PRIMARY KEY (room_id, turn),
  FOREIGN KEY (room_id, turn) REFERENCES turns(room_id, turn) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS quest_actions (
  room_id TEXT NOT NULL, turn INTEGER NOT NULL, user_id TEXT NOT NULL, command TEXT NOT NULL,
  PRIMARY KEY (room_id, turn, user_id),
  FOREIGN KEY (room_id, turn, user_id) REFERENCES actions(room_id, turn, user_id) ON DELETE CASCADE
);
