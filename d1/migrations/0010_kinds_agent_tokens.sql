-- Property kinds and read-only agent tokens.
-- Mirrors Migration 20 in src/lib/migrations.js.
--
-- sites.kind lets one instance track more than websites: 'website' (default),
-- 'chrome_extension', 'cal_link', 'ios_app', 'android_app'. Existing rows stay websites.
--
-- agent_tokens are bearer tokens an AI agent uses to call the read-only
-- /api/agent/* endpoints for one site. Only a SHA-256 hash of the token is
-- stored; the plain token is shown once when it is created.

ALTER TABLE sites ADD COLUMN kind TEXT NOT NULL DEFAULT 'website';

CREATE TABLE IF NOT EXISTS agent_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  token_prefix TEXT NOT NULL,
  created_by INTEGER,
  created_at TEXT DEFAULT (datetime('now')),
  last_used_at TEXT,
  revoked_at TEXT,
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_agent_tokens_site ON agent_tokens(site_id);
