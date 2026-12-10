-- Outbound API limits per provider (gsc, ga4, bing, google_oauth, later asc/play).
-- Mirrors Migration 22 in src/lib/migrations.js.
--
-- One row per provider: calls made today (UTC) against a daily budget, and a
-- cooldown set when the provider answers 429 / quota exceeded / ThrottleIP, so
-- the next cron skips it cleanly instead of hammering it and failing every site.

CREATE TABLE IF NOT EXISTS provider_limits (
  provider TEXT PRIMARY KEY,
  day TEXT,
  calls INTEGER DEFAULT 0,
  cooldown_until TEXT,
  last_status INTEGER,
  last_error TEXT,
  updated_at TEXT DEFAULT (datetime('now'))
);
