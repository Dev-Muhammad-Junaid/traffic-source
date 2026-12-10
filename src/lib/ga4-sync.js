/**
 * Daily GA4 sync: pulls four reports per linked site into D1.
 *
 *  ga4_daily                 date → sessions, users, new users, pageviews, engaged sessions, duration, key events
 *  ga4_daily_channels        date × default channel group × source × medium
 *  ga4_daily_pages           date × page path (top pages by views)
 *  ga4_daily_landing_pages   date × landing page
 *
 * The window re-fetches the last few days on every run (GA4 keeps processing
 * for ~48h) and widens to cover any gap since the newest stored day. Rows in the
 * window are replaced, not merged, so rows GA4 drops (thresholding) go too.
 */
import { getDb } from './db';
import { getGa4Link, refreshGa4AccessToken, runGa4Report, ga4Date } from './ga4';
import { decrypt } from './crypto';
import { isRateLimitError } from './rate-limit';

export const GA4_RETENTION_DAYS = 90;
const REFRESH_DAYS = 3;
const STALE_SYNC_MINUTES = 20;
// Caps keep a backfill inside Workers' per-invocation limits.
const MAX_PAGE_ROWS = 15000;
const MAX_LANDING_ROWS = 10000;
const MAX_CHANNEL_ROWS = 10000;

function isoDaysAgo(n, now = new Date()) {
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

function daysBetween(a, b) {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);
}

export async function resolveGa4Window(db, siteId, { backfill = false, now = new Date() } = {}) {
  const endDate = isoDaysAgo(1, now); // yesterday: today is still partial
  const full = { startDate: isoDaysAgo(GA4_RETENTION_DAYS, now), endDate, mode: 'backfill' };
  if (backfill) return full;
  const row = await db.prepare('SELECT MAX(date) AS d FROM ga4_daily WHERE site_id = ?').get(siteId);
  if (!row?.d) return full;
  const gap = daysBetween(endDate, row.d);
  if (gap > GA4_RETENTION_DAYS) return full;
  const lookback = Math.max(gap, 0) + REFRESH_DAYS;
  return { startDate: isoDaysAgo(lookback + 1, now), endDate, mode: gap > REFRESH_DAYS ? 'gap-fill' : 'incremental' };
}

const str = (v, max = 500) => String(v ?? '').slice(0, max);
const int = (v) => Math.round(Number(v) || 0);

/** Turn GA4 report rows into insert statements. Exported for tests. */
export function buildGa4Statements(siteId, { totals, channels, pages, landing }) {
  const out = [];
  for (const r of totals) {
    out.push({
      sql: `INSERT INTO ga4_daily (site_id, date, sessions, users, new_users, pageviews, engaged_sessions, avg_session_duration, key_events)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(site_id, date) DO UPDATE SET sessions = excluded.sessions, users = excluded.users,
              new_users = excluded.new_users, pageviews = excluded.pageviews, engaged_sessions = excluded.engaged_sessions,
              avg_session_duration = excluded.avg_session_duration, key_events = excluded.key_events`,
      params: [siteId, ga4Date(r.date), int(r.sessions), int(r.totalUsers), int(r.newUsers), int(r.screenPageViews),
        int(r.engagedSessions), Number(r.averageSessionDuration) || 0, Number(r.keyEvents) || 0],
    });
  }
  for (const r of channels) {
    out.push({
      sql: `INSERT INTO ga4_daily_channels (site_id, date, channel_group, source, medium, sessions, users, engaged_sessions, key_events)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(site_id, date, channel_group, source, medium) DO UPDATE SET sessions = excluded.sessions,
              users = excluded.users, engaged_sessions = excluded.engaged_sessions, key_events = excluded.key_events`,
      params: [siteId, ga4Date(r.date), str(r.sessionDefaultChannelGroup, 80) || '(not set)', str(r.sessionSource, 200) || '(not set)',
        str(r.sessionMedium, 80) || '(not set)', int(r.sessions), int(r.totalUsers), int(r.engagedSessions), Number(r.keyEvents) || 0],
    });
  }
  for (const r of pages) {
    out.push({
      sql: `INSERT INTO ga4_daily_pages (site_id, date, page_path, pageviews, users) VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(site_id, date, page_path) DO UPDATE SET pageviews = excluded.pageviews, users = excluded.users`,
      params: [siteId, ga4Date(r.date), str(r.pagePath) || '/', int(r.screenPageViews), int(r.totalUsers)],
    });
  }
  for (const r of landing) {
    out.push({
      sql: `INSERT INTO ga4_daily_landing_pages (site_id, date, landing_page, sessions, engaged_sessions, key_events) VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(site_id, date, landing_page) DO UPDATE SET sessions = excluded.sessions,
              engaged_sessions = excluded.engaged_sessions, key_events = excluded.key_events`,
      params: [siteId, ga4Date(r.date), str(r.landingPage) || '(not set)', int(r.sessions), int(r.engagedSessions), Number(r.keyEvents) || 0],
    });
  }
  return out;
}

export async function fetchGa4Reports(accessToken, propertyId, { startDate, endDate }) {
  const range = { startDate, endDate };
  // Sequential: keeps us well inside GA4's concurrent-request quota.
  const totals = await runGa4Report(accessToken, propertyId, {
    ...range,
    dimensions: ['date'],
    metrics: ['sessions', 'totalUsers', 'newUsers', 'screenPageViews', 'engagedSessions', 'averageSessionDuration', 'keyEvents'],
  });
  const channels = await runGa4Report(accessToken, propertyId, {
    ...range,
    dimensions: ['date', 'sessionDefaultChannelGroup', 'sessionSource', 'sessionMedium'],
    metrics: ['sessions', 'totalUsers', 'engagedSessions', 'keyEvents'],
    orderBy: 'sessions',
    maxRows: MAX_CHANNEL_ROWS,
  });
  const pages = await runGa4Report(accessToken, propertyId, {
    ...range,
    dimensions: ['date', 'pagePath'],
    metrics: ['screenPageViews', 'totalUsers'],
    orderBy: 'screenPageViews',
    maxRows: MAX_PAGE_ROWS,
  });
  const landing = await runGa4Report(accessToken, propertyId, {
    ...range,
    dimensions: ['date', 'landingPage'],
    metrics: ['sessions', 'engagedSessions', 'keyEvents'],
    orderBy: 'sessions',
    maxRows: MAX_LANDING_ROWS,
  });
  return { totals, channels, pages, landing };
}

export async function syncGa4Site(siteId, { backfill = false, now = new Date() } = {}) {
  const db = await getDb();
  const link = await getGa4Link(siteId);
  if (!link) return { skipped: true };
  const site = await db.prepare('SELECT user_id FROM sites WHERE id = ?').get(siteId);
  if (!site) return { skipped: true };

  const fail = async (message) => {
    await db
      .prepare("UPDATE ga4_site_links SET status = 'error', last_error = ? WHERE site_id = ?")
      .run(String(message).slice(0, 500), siteId);
    return { error: String(message) };
  };

  const conn = await db.prepare('SELECT refresh_token FROM ga4_connections WHERE user_id = ?').get(site.user_id);
  const refresh = conn?.refresh_token ? decrypt(conn.refresh_token) : null;
  if (!refresh) return fail('Google Analytics is not connected');

  const window = await resolveGa4Window(db, siteId, { backfill, now });
  await db
    .prepare("UPDATE ga4_site_links SET status = 'syncing', last_error = NULL, sync_started_at = datetime('now') WHERE site_id = ?")
    .run(siteId);

  try {
    const accessToken = await refreshGa4AccessToken(refresh);
    const reports = await fetchGa4Reports(accessToken, link.property_id, window);
    const replace = ['ga4_daily', 'ga4_daily_channels', 'ga4_daily_pages', 'ga4_daily_landing_pages'].map((table) => ({
      sql: `DELETE FROM ${table} WHERE site_id = ? AND date BETWEEN ? AND ?`,
      params: [siteId, window.startDate, window.endDate],
    }));
    const prune = ['ga4_daily', 'ga4_daily_channels', 'ga4_daily_pages', 'ga4_daily_landing_pages'].map((table) => ({
      sql: `DELETE FROM ${table} WHERE site_id = ? AND date < ?`,
      params: [siteId, isoDaysAgo(GA4_RETENTION_DAYS + 7, now)],
    }));
    await db.batch([...replace, ...buildGa4Statements(siteId, reports), ...prune]);
    await db
      .prepare("UPDATE ga4_site_links SET status = 'active', last_error = NULL, last_sync_at = datetime('now') WHERE site_id = ?")
      .run(siteId);
    return {
      mode: window.mode,
      startDate: window.startDate,
      endDate: window.endDate,
      rows: { totals: reports.totals.length, channels: reports.channels.length, pages: reports.pages.length, landing: reports.landing.length },
    };
  } catch (err) {
    return { ...(await fail(err.message || err)), rateLimited: isRateLimitError(err) };
  }
}

/** Sync every linked site that is stale. Called by /api/cron/ga4-sync. */
export async function syncAllGa4({ maxAgeHours = 20, force = false, userId = null } = {}) {
  const db = await getDb();
  const links = userId
    ? await db
        .prepare(
          `SELECT l.site_id, l.status, l.last_sync_at, l.sync_started_at
           FROM ga4_site_links l INNER JOIN sites s ON s.id = l.site_id WHERE s.user_id = ?`
        )
        .all(userId)
    : await db.prepare('SELECT site_id, status, last_sync_at, sync_started_at FROM ga4_site_links').all();

  const results = [];
  const skipped = [];
  for (const l of links) {
    if (l.status === 'syncing' && l.sync_started_at) {
      const age = Date.now() - new Date(`${l.sync_started_at}Z`).getTime();
      if (age < STALE_SYNC_MINUTES * 60 * 1000) {
        skipped.push({ siteId: l.site_id, reason: 'in progress' });
        continue;
      }
    }
    if (!force && l.last_sync_at && l.status !== 'error') {
      const age = Date.now() - new Date(`${l.last_sync_at}Z`).getTime();
      if (age < maxAgeHours * 60 * 60 * 1000) {
        skipped.push({ siteId: l.site_id, reason: 'fresh' });
        continue;
      }
    }
    try {
      const r = await syncGa4Site(l.site_id);
      results.push({ siteId: l.site_id, ...r });
      // Google Analytics said slow down: stop instead of failing every site.
      if (r?.rateLimited) return { synced: results.length, results, skipped, stopped: 'rate_limited' };
    } catch (err) {
      results.push({ siteId: l.site_id, error: err.message });
    }
  }
  return { synced: results.length, results, skipped };
}
