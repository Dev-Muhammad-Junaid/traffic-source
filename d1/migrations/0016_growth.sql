-- Growth: SEO, AEO and GEO tracking per product.
-- Google ranking updates, search settings (brand terms, competitors),
-- query-to-page pairs, index coverage, site checks, page speed, backlinks,
-- listings, AI answer tracking. Mirrors Migration 26 in src/lib/migrations.js.

CREATE TABLE IF NOT EXISTS search_updates (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  kind TEXT,
  begins_at TEXT NOT NULL,
  ends_at TEXT,
  url TEXT,
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS growth_settings (
  site_id INTEGER PRIMARY KEY,
  brand_terms TEXT,
  competitors TEXT,
  checks_at TEXT,
  links_at TEXT,
  pairs_at TEXT,
  last_error TEXT,
  updated_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS gsc_query_pages (
  site_id INTEGER NOT NULL,
  query TEXT NOT NULL,
  page TEXT NOT NULL,
  clicks INTEGER DEFAULT 0,
  impressions INTEGER DEFAULT 0,
  position REAL DEFAULT 0,
  start_date TEXT,
  end_date TEXT,
  PRIMARY KEY (site_id, query, page),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS index_status (
  site_id INTEGER NOT NULL,
  url TEXT NOT NULL,
  in_sitemap INTEGER DEFAULT 0,
  verdict TEXT,
  coverage_state TEXT,
  indexing_state TEXT,
  robots_state TEXT,
  fetch_state TEXT,
  google_canonical TEXT,
  user_canonical TEXT,
  last_crawl_at TEXT,
  inspected_at TEXT,
  error TEXT,
  first_seen_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (site_id, url),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS site_checks (
  site_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (site_id, date),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS backlinks (
  site_id INTEGER NOT NULL,
  source_url TEXT NOT NULL,
  target_url TEXT NOT NULL,
  source_domain TEXT NOT NULL,
  anchor TEXT,
  first_seen_at TEXT DEFAULT (datetime('now')),
  last_seen_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (site_id, source_url, target_url),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS authority_daily (
  site_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  referring_domains INTEGER,
  backlinks INTEGER,
  linked_pages INTEGER,
  page_rank REAL,
  opr_referring_domains INTEGER,
  domain_rating REAL,
  PRIMARY KEY (site_id, date),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS listings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  url TEXT,
  status TEXT DEFAULT 'todo',
  check_status TEXT,
  has_link INTEGER,
  nofollow INTEGER,
  checked_at TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ai_prompts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site_id INTEGER NOT NULL,
  prompt TEXT NOT NULL,
  active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ai_answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site_id INTEGER NOT NULL,
  prompt_id INTEGER NOT NULL,
  engine TEXT NOT NULL,
  date TEXT NOT NULL,
  mentioned INTEGER DEFAULT 0,
  cited INTEGER DEFAULT 0,
  rank INTEGER,
  competitors TEXT,
  citations TEXT,
  answer TEXT,
  error TEXT,
  UNIQUE (prompt_id, engine, date),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE,
  FOREIGN KEY (prompt_id) REFERENCES ai_prompts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ai_answers_site_date ON ai_answers(site_id, date);
CREATE INDEX IF NOT EXISTS idx_listings_site ON listings(site_id);
