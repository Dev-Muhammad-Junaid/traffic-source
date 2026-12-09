-- Google Analytics 4: a per-user Google connection (GA4 can live on a different
-- Google account from Search Console), a property link per site, and daily
-- reports synced by /api/cron/ga4-sync. Mirrors Migration 21 in src/lib/migrations.js.

CREATE TABLE IF NOT EXISTS ga4_connections (
  user_id INTEGER PRIMARY KEY,
  google_email TEXT,
  refresh_token TEXT NOT NULL,
  connected_at TEXT DEFAULT (datetime('now')),
  last_error TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ga4_site_links (
  site_id INTEGER PRIMARY KEY,
  property_id TEXT NOT NULL,
  property_name TEXT,
  status TEXT DEFAULT 'active',
  last_sync_at TEXT,
  last_error TEXT,
  sync_started_at TEXT,
  linked_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ga4_daily (
  site_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  sessions INTEGER DEFAULT 0,
  users INTEGER DEFAULT 0,
  new_users INTEGER DEFAULT 0,
  pageviews INTEGER DEFAULT 0,
  engaged_sessions INTEGER DEFAULT 0,
  avg_session_duration REAL DEFAULT 0,
  key_events REAL DEFAULT 0,
  PRIMARY KEY (site_id, date),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ga4_daily_channels (
  site_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  channel_group TEXT NOT NULL,
  source TEXT NOT NULL,
  medium TEXT NOT NULL,
  sessions INTEGER DEFAULT 0,
  users INTEGER DEFAULT 0,
  engaged_sessions INTEGER DEFAULT 0,
  key_events REAL DEFAULT 0,
  PRIMARY KEY (site_id, date, channel_group, source, medium),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ga4_daily_pages (
  site_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  page_path TEXT NOT NULL,
  pageviews INTEGER DEFAULT 0,
  users INTEGER DEFAULT 0,
  PRIMARY KEY (site_id, date, page_path),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ga4_daily_landing_pages (
  site_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  landing_page TEXT NOT NULL,
  sessions INTEGER DEFAULT 0,
  engaged_sessions INTEGER DEFAULT 0,
  key_events REAL DEFAULT 0,
  PRIMARY KEY (site_id, date, landing_page),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ga4_channels_site_date ON ga4_daily_channels(site_id, date);
CREATE INDEX IF NOT EXISTS idx_ga4_pages_site_date ON ga4_daily_pages(site_id, date);
CREATE INDEX IF NOT EXISTS idx_ga4_landing_site_date ON ga4_daily_landing_pages(site_id, date);
