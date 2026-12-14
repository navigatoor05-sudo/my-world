PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS worlds (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  genre TEXT DEFAULT '',
  setting TEXT DEFAULT '',
  rules TEXT DEFAULT '',
  game_date TEXT DEFAULT 'Year 1, Day 1',
  game_minutes INTEGER NOT NULL DEFAULT 0,
  time_speed INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_worlds_user ON worlds(user_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY,
  world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  surname TEXT DEFAULT '',
  age INTEGER,
  gender TEXT DEFAULT '',
  appearance TEXT DEFAULT '',
  personality TEXT DEFAULT '',
  biography TEXT DEFAULT '',
  occupation TEXT DEFAULT '',
  goals TEXT DEFAULT '',
  mood TEXT DEFAULT 'Нейтральное',
  hp REAL NOT NULL DEFAULT 100,
  hunger REAL NOT NULL DEFAULT 20,
  thirst REAL NOT NULL DEFAULT 20,
  stamina REAL NOT NULL DEFAULT 100,
  energy REAL NOT NULL DEFAULT 100,
  sleepiness REAL NOT NULL DEFAULT 0,
  hygiene REAL NOT NULL DEFAULT 100,
  social REAL NOT NULL DEFAULT 50,
  location TEXT DEFAULT '',
  activity TEXT DEFAULT '',
  portrait_key TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_characters_world ON characters(world_id);
CREATE TABLE IF NOT EXISTS relationships (
  id TEXT PRIMARY KEY,
  world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  from_character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  to_character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  familiarity REAL NOT NULL DEFAULT 0,
  friendship REAL NOT NULL DEFAULT 0,
  trust REAL NOT NULL DEFAULT 0,
  liking REAL NOT NULL DEFAULT 0,
  romance REAL NOT NULL DEFAULT 0,
  conflict REAL NOT NULL DEFAULT 0,
  dislike REAL NOT NULL DEFAULT 0,
  UNIQUE(from_character_id, to_character_id)
);
CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY,
  world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  summary TEXT NOT NULL,
  importance INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_memories_character ON memories(character_id, importance DESC, created_at DESC);
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL DEFAULT 'world',
  description TEXT NOT NULL,
  actor TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_events_world ON events(world_id, created_at DESC);
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  character_id TEXT REFERENCES characters(id) ON DELETE SET NULL,
  sender TEXT NOT NULL,
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'sent',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS ai_configs (
  world_id TEXT PRIMARY KEY REFERENCES worlds(id) ON DELETE CASCADE,
  base_url TEXT NOT NULL,
  model TEXT NOT NULL,
  encrypted_key TEXT NOT NULL,
  iv TEXT NOT NULL,
  system_prompt TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS scheduled_actions (
  id TEXT PRIMARY KEY,
  world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  character_id TEXT REFERENCES characters(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  due_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
);
