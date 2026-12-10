-- Cal.com booking links: an owned short link per product (/go/<slug>) that
-- records the click and redirects to Cal.com, and the bookings Cal.com's
-- signed webhook reports back. Mirrors Migration 23 in src/lib/migrations.js.

CREATE TABLE IF NOT EXISTS cal_links (
  site_id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  target_url TEXT NOT NULL,
  webhook_secret TEXT NOT NULL,
  last_event_at TEXT,
  last_error TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS cal_bookings (
  uid TEXT PRIMARY KEY,
  site_id INTEGER NOT NULL,
  booking_id INTEGER,
  event_type TEXT,
  title TEXT,
  status TEXT NOT NULL,
  start_time TEXT,
  end_time TEXT,
  attendee_domain TEXT,
  rescheduled_from TEXT,
  session_id TEXT,
  visitor_id TEXT,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  referrer_domain TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cal_bookings_site_created ON cal_bookings(site_id, created_at);
CREATE INDEX IF NOT EXISTS idx_cal_bookings_session ON cal_bookings(session_id);
