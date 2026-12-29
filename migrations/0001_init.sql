-- Cloudflare D1 schema for Dakal-e Man crowdsourced towers & 10-user consensus verification

CREATE TABLE IF NOT EXISTS towers (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL DEFAULT 'community',
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  operator_id TEXT NOT NULL,
  operator_raw TEXT,
  name TEXT NOT NULL,
  technologies TEXT NOT NULL DEFAULT '["unknown"]',
  category TEXT NOT NULL DEFAULT 'mobile_mast',
  height TEXT,
  structure TEXT,
  description TEXT,
  cell_id TEXT,
  lac TEXT,
  range_meters INTEGER,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'verified')),
  confirmations_count INTEGER NOT NULL DEFAULT 1,
  raw_tags TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_towers_lat_lng ON towers(lat, lng);
CREATE INDEX IF NOT EXISTS idx_towers_status ON towers(status);
CREATE INDEX IF NOT EXISTS idx_towers_operator ON towers(operator_id);

CREATE TABLE IF NOT EXISTS tower_confirmations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tower_id TEXT NOT NULL,
  reporter_id TEXT NOT NULL,
  note TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE(tower_id, reporter_id),
  FOREIGN KEY(tower_id) REFERENCES towers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_confirmations_tower ON tower_confirmations(tower_id);
