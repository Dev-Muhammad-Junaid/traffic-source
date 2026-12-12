-- Browser extensions, and products listed on more than one store.
-- A browser extension product can have a Chrome Web Store listing, a Mac App
-- Store listing (its Safari version), or both, so store links and daily store
-- numbers are now keyed by product AND store. 'chrome_extension' products
-- become 'extension'. Store links also keep the listing's icon, shown beside
-- the product on the Products page. Mirrors Migration 25 in src/lib/migrations.js.

UPDATE sites SET kind = 'extension' WHERE kind = 'chrome_extension';

CREATE TABLE app_links_v2 (
  site_id INTEGER NOT NULL,
  store TEXT NOT NULL,
  app_ref TEXT NOT NULL,
  app_name TEXT,
  status TEXT DEFAULT 'active',
  last_sync_at TEXT,
  last_error TEXT,
  sync_started_at TEXT,
  linked_at TEXT DEFAULT (datetime('now')),
  icon_url TEXT,
  PRIMARY KEY (site_id, store),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);
INSERT INTO app_links_v2 (site_id, store, app_ref, app_name, status, last_sync_at, last_error, sync_started_at, linked_at)
  SELECT site_id, store, app_ref, app_name, status, last_sync_at, last_error, sync_started_at, linked_at FROM app_links;
DROP TABLE app_links;
ALTER TABLE app_links_v2 RENAME TO app_links;

CREATE TABLE app_daily_v2 (
  site_id INTEGER NOT NULL,
  store TEXT NOT NULL,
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
  PRIMARY KEY (site_id, store, date),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);
INSERT INTO app_daily_v2 (site_id, store, date, installs, redownloads, updates, uninstalls, active_devices, total_installs, iap_units, refunds, rating_avg, rating_count)
  SELECT d.site_id, COALESCE((SELECT l.store FROM app_links l WHERE l.site_id = d.site_id LIMIT 1), 'app_store'), d.date,
         d.installs, d.redownloads, d.updates, d.uninstalls, d.active_devices, d.total_installs, d.iap_units, d.refunds, d.rating_avg, d.rating_count
  FROM app_daily d;
DROP TABLE app_daily;
ALTER TABLE app_daily_v2 RENAME TO app_daily;

CREATE TABLE app_daily_countries_v2 (
  site_id INTEGER NOT NULL,
  store TEXT NOT NULL,
  date TEXT NOT NULL,
  country TEXT NOT NULL,
  installs INTEGER DEFAULT 0,
  PRIMARY KEY (site_id, store, date, country),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);
INSERT INTO app_daily_countries_v2 (site_id, store, date, country, installs)
  SELECT c.site_id, COALESCE((SELECT l.store FROM app_links l WHERE l.site_id = c.site_id LIMIT 1), 'app_store'), c.date, c.country, c.installs
  FROM app_daily_countries c;
DROP TABLE app_daily_countries;
ALTER TABLE app_daily_countries_v2 RENAME TO app_daily_countries;

CREATE TABLE app_proceeds_v2 (
  site_id INTEGER NOT NULL,
  store TEXT NOT NULL,
  date TEXT NOT NULL,
  currency TEXT NOT NULL,
  amount REAL DEFAULT 0,
  PRIMARY KEY (site_id, store, date, currency),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);
INSERT INTO app_proceeds_v2 (site_id, store, date, currency, amount)
  SELECT p.site_id, COALESCE((SELECT l.store FROM app_links l WHERE l.site_id = p.site_id LIMIT 1), 'app_store'), p.date, p.currency, p.amount
  FROM app_proceeds p;
DROP TABLE app_proceeds;
ALTER TABLE app_proceeds_v2 RENAME TO app_proceeds;
