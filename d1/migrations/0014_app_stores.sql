-- App Store Connect and Google Play: a store link per app product, daily
-- installs and ratings, installs by country, proceeds per currency, reviews
-- and Android vitals, filled by /api/cron/apps-sync. Mirrors Migration 24
-- in src/lib/migrations.js.

CREATE TABLE IF NOT EXISTS app_links (
  site_id INTEGER PRIMARY KEY,
  store TEXT NOT NULL,
  app_ref TEXT NOT NULL,
  app_name TEXT,
  status TEXT DEFAULT 'active',
  last_sync_at TEXT,
  last_error TEXT,
  sync_started_at TEXT,
  linked_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS app_daily (
  site_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  installs INTEGER DEFAULT 0,
  redownloads INTEGER DEFAULT 0,
  updates INTEGER DEFAULT 0,
  uninstalls INTEGER DEFAULT 0,
  active_devices INTEGER,
  total_installs INTEGER,
  iap_units INTEGER DEFAULT 0,
  refunds INTEGER DEFAULT 0,
  rating_avg REAL,
  rating_count INTEGER,
  PRIMARY KEY (site_id, date),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS app_daily_countries (
  site_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  country TEXT NOT NULL,
  installs INTEGER DEFAULT 0,
  PRIMARY KEY (site_id, date, country),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS app_proceeds (
  site_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  currency TEXT NOT NULL,
  amount REAL DEFAULT 0,
  PRIMARY KEY (site_id, date, currency),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS app_reviews (
  store TEXT NOT NULL,
  review_id TEXT NOT NULL,
  site_id INTEGER NOT NULL,
  rating INTEGER,
  title TEXT,
  body TEXT,
  author TEXT,
  territory TEXT,
  app_version TEXT,
  created_at TEXT,
  PRIMARY KEY (store, review_id),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_app_reviews_site_created ON app_reviews(site_id, created_at);

CREATE TABLE IF NOT EXISTS app_vitals (
  site_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  crash_rate REAL,
  anr_rate REAL,
  user_crash_rate REAL,
  user_anr_rate REAL,
  PRIMARY KEY (site_id, date),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);
