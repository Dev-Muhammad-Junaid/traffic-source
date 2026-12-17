-- App Store Optimization (ASO) for iOS apps and Mac App Store (Safari) extensions.
-- aso_settings: the storefronts (countries) tracked per product.
-- aso_keywords: the search terms tracked per product.
-- aso_ranks: one row per keyword, country and day. web_rank is the position
--   in the App Store's own web search (top 12, ads skipped; NULL = not in the
--   top 12), top holds who ranked there. api_rank is the deeper position from
--   Apple's Search API (up to 200), read from the dashboard in the browser.
-- aso_listing: the title, subtitle and keyword field per locale, read from
--   App Store Connect (keywords are private, so only the owner can read them).
-- Mirrors Migration 28 in src/lib/migrations.js.

CREATE TABLE IF NOT EXISTS aso_settings (
  site_id INTEGER PRIMARY KEY,
  countries TEXT,
  listing_at TEXT,
  listing_error TEXT,
  updated_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS aso_keywords (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site_id INTEGER NOT NULL,
  keyword TEXT NOT NULL,
  active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now')),
  UNIQUE (site_id, keyword),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS aso_ranks (
  keyword_id INTEGER NOT NULL,
  country TEXT NOT NULL,
  date TEXT NOT NULL,
  web_rank INTEGER,
  web_checked_at TEXT,
  top TEXT,
  api_rank INTEGER,
  api_total INTEGER,
  api_checked_at TEXT,
  PRIMARY KEY (keyword_id, country, date),
  FOREIGN KEY (keyword_id) REFERENCES aso_keywords(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS aso_listing (
  site_id INTEGER NOT NULL,
  locale TEXT NOT NULL,
  name TEXT,
  subtitle TEXT,
  keywords TEXT,
  promotional_text TEXT,
  version TEXT,
  state TEXT,
  fetched_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (site_id, locale),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_aso_ranks_date ON aso_ranks(date);
