-- Checkup: one page that lists what to review across every product.
-- checkup_snapshots keeps the last computed checkup per user (rebuilt by the
-- daily Growth run and on demand), so the page opens without re-reading every
-- product's data. checkup_reviews records what the user marked as done or
-- snoozed, with an optional note (the decision taken), keyed by a stable item
-- key such as 'update:<update id>' or 'routine:weekly:2026-W51'.
-- Mirrors Migration 27 in src/lib/migrations.js.

CREATE TABLE IF NOT EXISTS checkup_snapshots (
  user_id INTEGER PRIMARY KEY,
  data TEXT NOT NULL,
  built_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS checkup_reviews (
  user_id INTEGER NOT NULL,
  item_key TEXT NOT NULL,
  status TEXT NOT NULL,
  note TEXT,
  snooze_until TEXT,
  reviewed_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, item_key),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
