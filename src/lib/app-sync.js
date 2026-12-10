/**
 * Daily sync for iOS and Android app products (/api/cron/apps-sync).
 *
 * iOS: Apple's daily sales report covers the whole account, so each date is
 * fetched once and split across the linked apps. The first run backfills
 * BACKFILL_DAYS; later runs refresh the last few days and fill any gap.
 * Android: each run reads the current and previous month's Play Console
 * files (Google rewrites them during the month), the last week of reviews
 * and 30 days of vitals.
 *
 * Statements run in one batch per app, sequentially, never in parallel.
 */
import { getDb } from './db';
import { isRateLimitError } from './rate-limit';
import { appRefFor, storeForKind, isoDaysAgo, datesBetween } from './app-data';
import {
  getAppStoreCredentials,
  appStoreToken,
  listAppStoreApps,
  fetchSalesReport,
  summarizeSales,
  fetchAppStoreReviews,
  fetchAppStoreRating,
} from './app-store';
import {
  getPlayCredentials,
  playAccessToken,
  fetchPlayInstalls,
  fetchPlayRatings,
  fetchPlayReviews,
  fetchPlayVitals,
} from './google-play';

export const BACKFILL_DAYS = 30;
const REFRESH_DAYS = 3;
const MAX_DAYS_PER_RUN = 35;
const STALE_SYNC_MINUTES = 20;

/** Make sure every iOS / Android product whose id can be read has a store link. */
export async function autoLinkApps(db, { userId = null } = {}) {
  const sites = userId
    ? await db.prepare("SELECT id, kind, domain FROM sites WHERE user_id = ? AND kind IN ('ios_app', 'android_app')").all(userId)
    : await db.prepare("SELECT id, kind, domain FROM sites WHERE kind IN ('ios_app', 'android_app')").all();
  const linked = [];
  for (const s of sites) {
    const ref = appRefFor(s.kind, s.domain);
    if (!ref) continue;
    const existing = await db.prepare('SELECT site_id, store FROM app_links WHERE site_id = ?').get(s.id);
    if (existing && existing.store === storeForKind(s.kind)) continue;
    await db
      .prepare(
        `INSERT INTO app_links (site_id, store, app_ref) VALUES (?, ?, ?)
         ON CONFLICT(site_id) DO UPDATE SET store = excluded.store, app_ref = excluded.app_ref, status = 'active', last_error = NULL`
      )
      .run(s.id, storeForKind(s.kind), ref);
    linked.push(s.id);
  }
  return linked;
}

const int = (v) => Math.round(Number(v) || 0);

/** One day of App Store sales for one app (summary null = nothing sold). Exported for tests. */
export function buildIosDayStatements(siteId, date, summary) {
  const s = summary || { installs: 0, redownloads: 0, updates: 0, iapUnits: 0, refunds: 0, proceeds: {}, countries: {} };
  const out = [
    {
      sql: `INSERT INTO app_daily (site_id, date, installs, redownloads, updates, iap_units, refunds)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(site_id, date) DO UPDATE SET installs = excluded.installs, redownloads = excluded.redownloads,
              updates = excluded.updates, iap_units = excluded.iap_units, refunds = excluded.refunds`,
      params: [siteId, date, int(s.installs), int(s.redownloads), int(s.updates), int(s.iapUnits), int(s.refunds)],
    },
    { sql: 'DELETE FROM app_daily_countries WHERE site_id = ? AND date = ?', params: [siteId, date] },
    { sql: 'DELETE FROM app_proceeds WHERE site_id = ? AND date = ?', params: [siteId, date] },
  ];
  for (const [country, installs] of Object.entries(s.countries || {})) {
    if (!installs) continue;
    out.push({
      sql: 'INSERT INTO app_daily_countries (site_id, date, country, installs) VALUES (?, ?, ?, ?)',
      params: [siteId, date, country.slice(0, 8), int(installs)],
    });
  }
  for (const [currency, amount] of Object.entries(s.proceeds || {})) {
    if (!amount) continue;
    out.push({
      sql: 'INSERT INTO app_proceeds (site_id, date, currency, amount) VALUES (?, ?, ?, ?)',
      params: [siteId, date, currency.slice(0, 8), Number(amount)],
    });
  }
  return out;
}

/** A month of Play installs and ratings for one app. Exported for tests. */
export function buildPlayStatements(siteId, installDays, ratingDays) {
  const out = [];
  for (const [date, d] of installDays || []) {
    out.push({
      sql: `INSERT INTO app_daily (site_id, date, installs, uninstalls, updates, active_devices, total_installs)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(site_id, date) DO UPDATE SET installs = excluded.installs, uninstalls = excluded.uninstalls,
              updates = excluded.updates, active_devices = excluded.active_devices, total_installs = excluded.total_installs`,
      params: [siteId, date, int(d.installs), int(d.uninstalls), int(d.updates), d.hasActive ? int(d.activeDevices) : null, d.hasTotal ? int(d.totalInstalls) : null],
    });
    if (Object.keys(d.countries || {}).length) {
      out.push({ sql: 'DELETE FROM app_daily_countries WHERE site_id = ? AND date = ?', params: [siteId, date] });
      for (const [country, installs] of Object.entries(d.countries)) {
        out.push({
          sql: 'INSERT INTO app_daily_countries (site_id, date, country, installs) VALUES (?, ?, ?, ?)',
          params: [siteId, date, country.slice(0, 8), int(installs)],
        });
      }
    }
  }
  for (const [date, r] of ratingDays || []) {
    if (r.average == null) continue;
    out.push({
      sql: `INSERT INTO app_daily (site_id, date, rating_avg) VALUES (?, ?, ?)
            ON CONFLICT(site_id, date) DO UPDATE SET rating_avg = excluded.rating_avg`,
      params: [siteId, date, r.average],
    });
  }
  return out;
}

export function buildReviewStatements(siteId, store, reviews) {
  return reviews
    .filter((r) => r.id)
    .map((r) => ({
      sql: `INSERT INTO app_reviews (store, review_id, site_id, rating, title, body, author, territory, app_version, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(store, review_id) DO UPDATE SET rating = excluded.rating, title = excluded.title, body = excluded.body,
              app_version = COALESCE(excluded.app_version, app_reviews.app_version), created_at = excluded.created_at
            WHERE app_reviews.site_id = excluded.site_id`,
      params: [
        store,
        String(r.id).slice(0, 200),
        siteId,
        r.rating == null ? null : int(r.rating),
        r.title ? String(r.title).slice(0, 300) : null,
        r.body ? String(r.body).slice(0, 4000) : null,
        r.author ? String(r.author).slice(0, 120) : null,
        r.territory ? String(r.territory).slice(0, 16) : null,
        r.appVersion ? String(r.appVersion).slice(0, 40) : null,
        r.createdAt || null,
      ],
    }));
}

function monthsCovering(from, to) {
  const out = [];
  const d = new Date(`${from.slice(0, 7)}-01T00:00:00Z`);
  const end = to.slice(0, 7);
  while (d.toISOString().slice(0, 7) <= end) {
    out.push(d.toISOString().slice(0, 7).replace('-', ''));
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return out;
}

async function markSyncing(db, siteId) {
  await db
    .prepare("UPDATE app_links SET status = 'syncing', last_error = NULL, sync_started_at = datetime('now') WHERE site_id = ?")
    .run(siteId);
}

async function markDone(db, siteId, appName) {
  await db
    .prepare(
      "UPDATE app_links SET status = 'active', last_error = NULL, last_sync_at = datetime('now'), app_name = COALESCE(?, app_name) WHERE site_id = ?"
    )
    .run(appName || null, siteId);
}

async function markError(db, siteId, message) {
  await db.prepare("UPDATE app_links SET status = 'error', last_error = ? WHERE site_id = ?").run(String(message).slice(0, 500), siteId);
}

function isDue(link, { force, maxAgeHours }) {
  if (link.status === 'syncing' && link.sync_started_at) {
    const age = Date.now() - new Date(`${link.sync_started_at}Z`).getTime();
    if (age < STALE_SYNC_MINUTES * 60 * 1000) return false;
  }
  if (force || !link.last_sync_at || link.status === 'error') return true;
  return Date.now() - new Date(`${link.last_sync_at}Z`).getTime() >= maxAgeHours * 3600 * 1000;
}

async function syncIos(db, links, { now }) {
  const results = [];
  const creds = await getAppStoreCredentials();
  if (!creds) {
    for (const l of links) {
      await markError(db, l.site_id, 'App Store Connect is not connected. Add an API key in Settings → Integrations.');
      results.push({ siteId: l.site_id, error: 'not_connected' });
    }
    return { results };
  }

  for (const l of links) await markSyncing(db, l.site_id);
  try {
    const token = await appStoreToken(creds);
    const apps = await listAppStoreApps(token);
    const byId = new Map(apps.map((a) => [String(a.id), a]));
    const skuToId = new Map(apps.filter((a) => a.sku).map((a) => [a.sku, String(a.id)]));

    // Sales: one report a day for the whole account.
    let salesNote = null;
    if (creds.vendorNumber) {
      const end = isoDaysAgo(1, now);
      let start = isoDaysAgo(REFRESH_DAYS, now);
      for (const l of links) {
        const row = await db.prepare('SELECT MAX(date) AS d FROM app_daily WHERE site_id = ? AND installs IS NOT NULL AND updates IS NOT NULL').get(l.site_id);
        const from = row?.d ? isoDaysAgo(REFRESH_DAYS, new Date(`${row.d}T12:00:00Z`)) : isoDaysAgo(BACKFILL_DAYS, now);
        if (from < start) start = from;
      }
      const dates = datesBetween(start, end).slice(-MAX_DAYS_PER_RUN);
      for (const date of dates) {
        const rows = await fetchSalesReport(token, creds.vendorNumber, date);
        const summary = summarizeSales(rows, skuToId);
        const statements = links.flatMap((l) => buildIosDayStatements(l.site_id, date, summary.get(String(l.app_ref)) || null));
        await db.batch(statements);
      }
    } else {
      salesNote = 'Add your vendor number in Settings → Integrations to get downloads and proceeds.';
    }

    for (const l of links) {
      try {
        if (!byId.has(String(l.app_ref))) {
          await markError(db, l.site_id, `App ${l.app_ref} is not on this App Store Connect account.`);
          results.push({ siteId: l.site_id, error: 'app_not_found' });
          continue;
        }
        const reviews = await fetchAppStoreReviews(token, l.app_ref, 50);
        const rating = await fetchAppStoreRating(l.app_ref);
        const statements = buildReviewStatements(l.site_id, 'app_store', reviews);
        if (rating?.average != null) {
          statements.push({
            sql: `INSERT INTO app_daily (site_id, date, rating_avg, rating_count) VALUES (?, ?, ?, ?)
                  ON CONFLICT(site_id, date) DO UPDATE SET rating_avg = excluded.rating_avg, rating_count = excluded.rating_count`,
            params: [l.site_id, isoDaysAgo(0, now), rating.average, rating.count],
          });
        }
        if (statements.length) await db.batch(statements);
        await markDone(db, l.site_id, byId.get(String(l.app_ref))?.name);
        if (salesNote) await db.prepare('UPDATE app_links SET last_error = ? WHERE site_id = ?').run(salesNote, l.site_id);
        results.push({ siteId: l.site_id, reviews: reviews.length, rating: rating?.average ?? null });
      } catch (err) {
        await markError(db, l.site_id, err.message || err);
        results.push({ siteId: l.site_id, error: err.message, rateLimited: isRateLimitError(err) });
        if (isRateLimitError(err)) return { results, stopped: 'rate_limited' };
      }
    }
  } catch (err) {
    for (const l of links) await markError(db, l.site_id, err.message || err);
    results.push({ error: err.message, rateLimited: isRateLimitError(err) });
    return { results, stopped: isRateLimitError(err) ? 'rate_limited' : 'error' };
  }
  return { results };
}

async function syncAndroid(db, links, { now }) {
  const results = [];
  const creds = await getPlayCredentials();
  if (!creds) {
    for (const l of links) {
      await markError(db, l.site_id, 'Google Play is not connected. Add a service account in Settings → Integrations.');
      results.push({ siteId: l.site_id, error: 'not_connected' });
    }
    return { results };
  }

  let token;
  try {
    token = await playAccessToken(creds.account);
  } catch (err) {
    for (const l of links) await markError(db, l.site_id, err.message || err);
    return { results: [{ error: err.message }], stopped: 'error' };
  }

  for (const l of links) {
    await markSyncing(db, l.site_id);
    const pkg = l.app_ref;
    const notes = [];
    try {
      const statements = [];
      if (creds.bucket) {
        let found = false;
        for (const month of monthsCovering(isoDaysAgo(BACKFILL_DAYS, now), isoDaysAgo(0, now))) {
          const installs = await fetchPlayInstalls(token, creds.bucket, pkg, month);
          const ratings = await fetchPlayRatings(token, creds.bucket, pkg, month);
          if (installs) found = true;
          statements.push(...buildPlayStatements(l.site_id, installs?.days, ratings));
        }
        if (!found) notes.push(`No Play Console install reports for ${pkg} yet. They appear a few days after the app's first installs.`);
      } else {
        notes.push('Add the reports bucket in Settings → Integrations to get installs and ratings.');
      }

      try {
        statements.push(...buildReviewStatements(l.site_id, 'google_play', await fetchPlayReviews(token, pkg)));
      } catch (err) {
        if (isRateLimitError(err)) throw err;
        notes.push(err.message);
      }

      try {
        const vitals = await fetchPlayVitals(token, pkg, isoDaysAgo(30, now), isoDaysAgo(0, now));
        for (const [date, v] of vitals) {
          statements.push({
            sql: `INSERT INTO app_vitals (site_id, date, crash_rate, anr_rate, user_crash_rate, user_anr_rate) VALUES (?, ?, ?, ?, ?, ?)
                  ON CONFLICT(site_id, date) DO UPDATE SET crash_rate = excluded.crash_rate, anr_rate = excluded.anr_rate,
                    user_crash_rate = excluded.user_crash_rate, user_anr_rate = excluded.user_anr_rate`,
            params: [l.site_id, date, v.crashRate ?? null, v.anrRate ?? null, v.userCrashRate ?? null, v.userAnrRate ?? null],
          });
        }
      } catch (err) {
        if (isRateLimitError(err)) throw err;
        notes.push(err.message);
      }

      if (statements.length) await db.batch(statements);
      await markDone(db, l.site_id, null);
      if (notes.length) await db.prepare('UPDATE app_links SET last_error = ? WHERE site_id = ?').run(notes.join(' ').slice(0, 500), l.site_id);
      results.push({ siteId: l.site_id, statements: statements.length, notes });
    } catch (err) {
      await markError(db, l.site_id, err.message || err);
      results.push({ siteId: l.site_id, error: err.message, rateLimited: isRateLimitError(err) });
      if (isRateLimitError(err)) return { results, stopped: 'rate_limited' };
    }
  }
  return { results };
}

/** Sync every app product that is due. `siteIds` limits it (Sync now). */
export async function syncAllApps({ force = false, maxAgeHours = 20, userId = null, siteIds = null, now = new Date() } = {}) {
  const db = await getDb();
  await autoLinkApps(db, { userId });
  const links = userId
    ? await db.prepare('SELECT l.* FROM app_links l JOIN sites s ON s.id = l.site_id WHERE s.user_id = ?').all(userId)
    : await db.prepare('SELECT * FROM app_links').all();
  const due = links.filter((l) => (!siteIds || siteIds.includes(Number(l.site_id))) && isDue(l, { force, maxAgeHours }));

  const ios = due.filter((l) => l.store === 'app_store');
  const android = due.filter((l) => l.store === 'google_play');
  const out = { synced: due.length, skipped: links.length - due.length };
  if (ios.length) out.appStore = await syncIos(db, ios, { now });
  if (android.length) out.googlePlay = await syncAndroid(db, android, { now });
  return out;
}
