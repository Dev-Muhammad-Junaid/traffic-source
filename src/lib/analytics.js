import { getDb } from './db';
import { upgradePlainStripeKeys } from './stripe-key';

export function parseDateRange(query) {
  const { from, to, period } = query;
  if (from && to) {
    return { from, to };
  }
  const now = new Date();
  const periods = {
    '24h': 1,
    '7d': 7,
    '30d': 30,
    '90d': 90,
    '12m': 365,
  };
  const days = periods[period] || 30;
  const fromDate = new Date(now);
  fromDate.setDate(fromDate.getDate() - days);
  return {
    from: fromDate.toISOString().slice(0, 10),
    to: now.toISOString().slice(0, 10),
  };
}

/**
 * Bounces and average session length for a date range, read from sessions.
 * daily_stats only carries visitors, sessions and pageviews (the tracker
 * keeps those up to date as visits arrive), so its bounces and avg_duration
 * columns stay at 0. Totals read from daily_stats take these two from here.
 * `bounce_sessions` is the denominator that matches `total_bounces`.
 */
export async function withSessionQuality(db, siteId, totals, range) {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS sessions,
              COALESCE(SUM(is_bounce), 0) AS bounces,
              COALESCE(AVG(duration), 0) AS avg_duration
       FROM sessions
       WHERE site_id = ? AND started_at >= ? AND started_at <= ?`
    )
    .get(siteId, range.from, `${range.to} 23:59:59`);
  return {
    ...totals,
    total_bounces: row?.bounces || 0,
    bounce_sessions: row?.sessions || 0,
    avg_duration: row?.avg_duration || 0,
  };
}

export function bounceRateOf(totals) {
  const denom = totals.bounce_sessions ?? totals.total_sessions;
  return denom > 0 ? ((totals.total_bounces / denom) * 100).toFixed(1) : 0;
}

/**
 * The site if this user owns it. The Stripe secret key never leaves the
 * server: it is dropped here (several routes send the site to the browser)
 * and replaced by a stripe_connected flag.
 */
export async function verifySiteOwnership(siteId, userId) {
  const db = await getDb();
  // Cheap no-op once every key is encrypted; upgrades any saved in plain text.
  await upgradePlainStripeKeys(db);
  const row = await db.prepare('SELECT * FROM sites WHERE id = ? AND user_id = ?').get(siteId, userId);
  return publicSite(row);
}

export function publicSite(row) {
  if (!row) return row;
  const { stripe_secret_key: key, ...rest } = row;
  return { ...rest, stripe_connected: Boolean(key) };
}

export async function getBreakdown(siteId, dateRange, table, groupField, limit = 20) {
  const db = await getDb();
  const timeField = table === 'sessions' ? 'started_at' : 'timestamp';
  return await db
    .prepare(
      `SELECT ${groupField} as name, COUNT(*) as count
       FROM ${table}
       WHERE site_id = ? AND datetime(${timeField}) BETWEEN ? AND ?
       AND ${groupField} IS NOT NULL AND ${groupField} != ''
       GROUP BY ${groupField}
       ORDER BY count DESC
       LIMIT ?`
    )
    .all(siteId, dateRange.from, dateRange.to + ' 23:59:59', limit);
}
