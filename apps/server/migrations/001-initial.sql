CREATE TABLE rooms (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL CHECK (code GLOB '[0-9][0-9][0-9][0-9]'),
  host_id TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity BETWEEN 2 AND 4),
  scenario_id TEXT NOT NULL,
  scenario_version INTEGER NOT NULL,
  scenario_title TEXT NOT NULL,
  phase TEXT NOT NULL CHECK (phase IN ('WAITING', 'COLLECTING', 'RESOLVING', 'ENDED')),
  revision INTEGER NOT NULL DEFAULT 0,
  turn INTEGER NOT NULL DEFAULT 0,
  deadline INTEGER,
  resolve_by INTEGER,
  referee_attempts INTEGER NOT NULL DEFAULT 0,
  narration_attempts INTEGER NOT NULL DEFAULT 0,
  story_state TEXT NOT NULL,
  outcome TEXT,
  reveals TEXT,
  updated_at INTEGER NOT NULL
);

CREATE TABLE members (
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  role_id TEXT,
  PRIMARY KEY (room_id, user_id),
  UNIQUE (room_id, role_id)
);

CREATE INDEX members_by_user ON members (user_id, room_id);
CREATE INDEX rooms_by_phase ON rooms (phase, deadline, resolve_by);

CREATE TABLE actions (
  room_id TEXT NOT NULL,
  turn INTEGER NOT NULL,
  user_id TEXT NOT NULL,
  request_id TEXT,
  text TEXT,
  PRIMARY KEY (room_id, turn, user_id),
  UNIQUE (room_id, user_id, request_id),
  FOREIGN KEY (room_id, user_id) REFERENCES members(room_id, user_id) ON DELETE CASCADE,
  CHECK ((request_id IS NULL) = (text IS NULL))
);

CREATE TABLE turns (
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  turn INTEGER NOT NULL,
  scene TEXT NOT NULL,
  text TEXT NOT NULL,
  mode TEXT NOT NULL,
  PRIMARY KEY (room_id, turn)
);

CREATE TABLE clues (
  room_id TEXT NOT NULL,
  turn INTEGER NOT NULL,
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  title TEXT NOT NULL,
  text TEXT NOT NULL,
  PRIMARY KEY (room_id, turn, user_id, id),
  FOREIGN KEY (room_id, turn) REFERENCES turns(room_id, turn) ON DELETE CASCADE,
  FOREIGN KEY (room_id, user_id) REFERENCES members(room_id, user_id) ON DELETE CASCADE
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX sessions_by_expiry ON sessions (expires_at);

PRAGMA user_version = 1;
