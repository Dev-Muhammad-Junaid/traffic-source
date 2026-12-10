/**
 * Google Analytics 4: connection, property links and API calls.
 *
 * GA4 uses the same Google Cloud OAuth client as Search Console (client id and
 * secret in app_settings) and the same redirect URI (/api/auth/google/callback),
 * but its own refresh token in ga4_connections. That way GA4 can be connected
 * with a different Google account from Search Console.
 */
import { getDb } from './db';
import { encrypt, decrypt } from './crypto';
import { getGscCredentials, buildAuthUrl } from './gsc';
import { fetchWithLimits } from './rate-limit';

export const GA4_SCOPES = 'https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/userinfo.email';
export const GA4_STATE_PREFIX = 'ga4.';
export const GA4_STATE_COOKIE = 'ga4_state';

const ADMIN_BASE = 'https://analyticsadmin.googleapis.com/v1beta';
const DATA_BASE = 'https://analyticsdata.googleapis.com/v1beta';

// ───── OAuth ─────

/** `select_account` lets the user pick the Google account that owns GA4. */
export function buildGa4AuthUrl({ clientId, redirectUri, state }) {
  return buildAuthUrl({ clientId, redirectUri, state, scope: GA4_SCOPES, prompt: 'consent select_account' });
}

export function isGa4State(state) {
  return typeof state === 'string' && state.startsWith(GA4_STATE_PREFIX);
}

export async function refreshGa4AccessToken(refreshToken) {
  const { clientId, clientSecret } = await getGscCredentials();
  if (!clientId || !clientSecret) throw new Error('Google OAuth client is not configured');
  const res = await fetchWithLimits('google_oauth', 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) throw new Error(`Google token refresh failed: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()).access_token;
}

// ───── connection (per user) ─────

export async function getGa4Connection(userId) {
  const db = await getDb();
  return db.prepare('SELECT * FROM ga4_connections WHERE user_id = ?').get(userId);
}

export async function saveGa4Connection({ userId, refreshToken, googleEmail }) {
  const db = await getDb();
  await db
    .prepare(
      `INSERT INTO ga4_connections (user_id, refresh_token, google_email, connected_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET
         refresh_token = excluded.refresh_token,
         google_email = excluded.google_email,
         connected_at = excluded.connected_at,
         last_error = NULL`
    )
    .run(userId, encrypt(refreshToken), googleEmail);
}

export async function deleteGa4Connection(userId) {
  const db = await getDb();
  const sites = await db.prepare('SELECT id FROM sites WHERE user_id = ?').all(userId);
  for (const { id } of sites) await deleteGa4SiteData(db, id);
  await db.prepare('DELETE FROM ga4_connections WHERE user_id = ?').run(userId);
}

export async function ga4AccessTokenForUser(userId) {
  const conn = await getGa4Connection(userId);
  const refresh = conn?.refresh_token ? decrypt(conn.refresh_token) : null;
  if (!refresh) throw new Error('Google Analytics is not connected');
  return refreshGa4AccessToken(refresh);
}

// ───── property link (per site) ─────

/** Accepts "123456", "properties/123456" or a GA4 URL fragment like "p123456". */
export function normalizePropertyId(value) {
  const match = /(\d{4,})/.exec(String(value || ''));
  return match ? match[1] : null;
}

export async function getGa4Link(siteId) {
  const db = await getDb();
  return db.prepare('SELECT * FROM ga4_site_links WHERE site_id = ?').get(siteId);
}

export async function linkGa4Property(siteId, propertyId, propertyName) {
  const db = await getDb();
  await db
    .prepare(
      `INSERT INTO ga4_site_links (site_id, property_id, property_name, status, linked_at)
       VALUES (?, ?, ?, 'active', datetime('now'))
       ON CONFLICT(site_id) DO UPDATE SET
         property_id = excluded.property_id,
         property_name = excluded.property_name,
         status = 'active', last_error = NULL, last_sync_at = NULL, sync_started_at = NULL`
    )
    .run(siteId, propertyId, propertyName || null);
}

async function deleteGa4SiteData(db, siteId) {
  for (const table of ['ga4_site_links', 'ga4_daily', 'ga4_daily_channels', 'ga4_daily_pages', 'ga4_daily_landing_pages']) {
    await db.prepare(`DELETE FROM ${table} WHERE site_id = ?`).run(siteId);
  }
}

export async function unlinkGa4Site(siteId) {
  const db = await getDb();
  await deleteGa4SiteData(db, siteId);
}

// ───── GA4 Admin + Data API ─────

async function googleJson(url, accessToken, init = {}) {
  const res = await fetchWithLimits('ga4', url, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = {};
  }
  if (!res.ok) {
    const message = data?.error?.message || text.slice(0, 300) || `HTTP ${res.status}`;
    throw new Error(`Google Analytics API: ${message}`);
  }
  return data;
}

/** Every GA4 property the connected account can read, flattened. */
export async function listGa4Properties(accessToken) {
  const out = [];
  let pageToken = '';
  for (let page = 0; page < 10; page++) {
    const url = new URL(`${ADMIN_BASE}/accountSummaries`);
    url.searchParams.set('pageSize', '200');
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const data = await googleJson(url.toString(), accessToken);
    for (const account of data.accountSummaries || []) {
      for (const p of account.propertySummaries || []) {
        out.push({
          id: normalizePropertyId(p.property),
          name: p.displayName || p.property,
          account: account.displayName || account.account,
        });
      }
    }
    pageToken = data.nextPageToken;
    if (!pageToken) break;
  }
  return out;
}

/** GA4 returns dates as YYYYMMDD. */
export function ga4Date(value) {
  const v = String(value || '');
  return /^\d{8}$/.test(v) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}` : v;
}

/**
 * runReport with automatic paging. Returns rows as plain objects keyed by the
 * dimension and metric names.
 */
export async function runGa4Report(accessToken, propertyId, { startDate, endDate, dimensions, metrics, orderBy, limit = 10000, maxRows = 50000 }) {
  const rows = [];
  let offset = 0;
  while (offset < maxRows) {
    const data = await googleJson(`${DATA_BASE}/properties/${propertyId}:runReport`, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        dateRanges: [{ startDate, endDate }],
        dimensions: dimensions.map((name) => ({ name })),
        metrics: metrics.map((name) => ({ name })),
        limit,
        offset,
        keepEmptyRows: false,
        ...(orderBy ? { orderBys: [{ metric: { metricName: orderBy }, desc: true }] } : {}),
      }),
    });
    for (const r of data.rows || []) {
      const row = {};
      dimensions.forEach((d, i) => {
        row[d] = r.dimensionValues?.[i]?.value ?? '';
      });
      metrics.forEach((m, i) => {
        row[m] = Number(r.metricValues?.[i]?.value ?? 0);
      });
      rows.push(row);
    }
    const total = Number(data.rowCount || 0);
    offset += limit;
    if (!data.rows?.length || offset >= total) break;
  }
  return rows;
}

/**
 * What a GA4 property name should contain to be the likely match for a
 * product: the extension id for a Chrome extension (Chrome Web Store
 * properties are named after it), the Cal.com username or page path for a
 * booking link, and the first label of the domain for a website.
 */
export function ga4MatchToken(site) {
  const raw = String(site?.domain || '').trim().toLowerCase();
  if (site?.kind === 'chrome_extension') {
    const id = raw.match(/[a-p]{32}/);
    if (id) return id[0];
  }
  if (site?.kind === 'cal_link') {
    const path = raw.replace(/^https?:\/\//, '').split('/').slice(1).filter(Boolean);
    if (path[0]) return path[0];
  }
  const host = raw.replace(/^https?:\/\//, '').split('/')[0].replace(/^www\./, '');
  return host.split('.')[0] || null;
}
