-- v1.3 uses a fresh database. Historical rooms retain their printable code.
CREATE UNIQUE INDEX active_room_code ON rooms(code) WHERE phase <> 'ENDED';
CREATE TABLE model_turns (
  day TEXT NOT NULL, room_id TEXT NOT NULL, turn INTEGER NOT NULL, user_id TEXT NOT NULL,
  PRIMARY KEY(room_id, turn, user_id)
);
CREATE INDEX daily_usage ON model_turns(day,user_id);
PRAGMA user_version = 6;
