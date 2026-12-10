/**
 * Google Play for Android app products.
 *
 * Uses a Google Cloud service account (its JSON key is stored encrypted in
 * app_settings), invited in Play Console → Users and permissions with
 * "View app information and download bulk reports" (global) and, for
 * reviews, "Reply to reviews". This avoids the user OAuth flow and works
 * whichever Google account owns the Play developer account.
 *
 *  - Installs, uninstalls, active devices and ratings: the monthly CSVs Play
 *    Console writes to its Cloud Storage bucket (pubsite_prod_rev_…),
 *    UTF-16, posted within a few days and rewritten during the month.
 *  - Reviews with text from the last week: Android Publisher reviews.list.
 *  - Crash and ANR rates: Play Developer Reporting API.
 */
import { getDb } from './db';
import { encrypt, decrypt } from './crypto';
import { signRs256 } from './jwt';
import { fetchWithLimits } from './rate-limit';
import { decodeReport, recordsOf, num, isoDate } from './app-data';

const SCOPES = [
  'https://www.googleapis.com/auth/devstorage.read_only',
  'https://www.googleapis.com/auth/androidpublisher',
  'https://www.googleapis.com/auth/playdeveloperreporting',
];

export async function getPlayCredentials() {
  const db = await getDb();
  const rows = await db
    .prepare("SELECT key, value FROM app_settings WHERE key IN ('play_service_account', 'play_bucket')")
    .all();
  const v = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  if (!v.play_service_account) return null;
  try {
    const account = JSON.parse(decrypt(v.play_service_account));
    return { account, bucket: v.play_bucket || null };
  } catch {
    return null;
  }
}

export async function savePlayCredentials({ account, bucket }) {
  const db = await getDb();
  const values = { play_service_account: encrypt(JSON.stringify(account)), play_bucket: bucket || '' };
  for (const [key, value] of Object.entries(values)) {
    await db
      .prepare(
        `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
      )
      .run(key, value);
  }
}

export async function clearPlayCredentials() {
  const db = await getDb();
  await db.prepare("DELETE FROM app_settings WHERE key IN ('play_service_account', 'play_bucket')").run();
}

/** Parse the pasted service-account JSON and bucket. Returns only the fields we need. */
export function cleanPlayInput(body = {}) {
  let parsed;
  try {
    parsed = typeof body.serviceAccount === 'string' ? JSON.parse(body.serviceAccount) : body.serviceAccount;
  } catch {
    throw new Error('Paste the whole service account JSON key file');
  }
  if (parsed?.type !== 'service_account' || !parsed.client_email || !parsed.private_key) {
    throw new Error('That is not a service account key: it needs type "service_account", client_email and private_key');
  }
  const raw = String(body.bucket || '').trim().replace(/^gs:\/\//, '').replace(/\/.*$/, '');
  if (raw && !/^pubsite_prod_[a-z0-9_]+$/i.test(raw)) {
    throw new Error('The reports bucket looks like pubsite_prod_rev_01234567890987654321 (Play Console → Download reports → Copy Cloud Storage URI)');
  }
  return {
    account: { client_email: parsed.client_email, private_key: parsed.private_key, project_id: parsed.project_id || null },
    bucket: raw || null,
  };
}

/** Exchange a signed service-account assertion for an access token. */
export async function playAccessToken(account, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  const assertion = await signRs256(account.private_key, {}, {
    iss: account.client_email,
    scope: SCOPES.join(' '),
    aud: 'https://oauth2.googleapis.com/token',
    iat,
    exp: iat + 3600,
  });
  const res = await fetchWithLimits('google_oauth', 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) {
    throw new Error(`Google refused the service account (${body.error_description || body.error || `HTTP ${res.status}`})`);
  }
  return body.access_token;
}

async function playError(res, what) {
  const body = await res.json().catch(() => null);
  const msg = body?.error?.message || `HTTP ${res.status}`;
  if (res.status === 401 || res.status === 403) {
    return new Error(`${what}: no access (${msg}). Invite the service account in Play Console → Users and permissions.`);
  }
  return new Error(`${what}: ${msg}`);
}

/** Download one object from the reports bucket. Returns null if it doesn't exist (yet). */
export async function gcsObject(token, bucket, path) {
  const url = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(path)}?alt=media`;
  const res = await fetchWithLimits('google_play', url, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 404) return null;
  if (!res.ok) throw await playError(res, 'Play Console reports');
  return new Uint8Array(await res.arrayBuffer());
}

/** Names of report files under a prefix, to check access and find a package's files. */
export async function gcsList(token, bucket, prefix, max = 20) {
  const url = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o?prefix=${encodeURIComponent(prefix)}&maxResults=${max}&fields=items(name)`;
  const res = await fetchWithLimits('google_play', url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw await playError(res, 'Play Console reports');
  const body = await res.json().catch(() => ({}));
  return (body.items || []).map((i) => i.name);
}

const pick = (r, ...names) => {
  for (const n of names) if (r[n] !== undefined && r[n] !== '') return r[n];
  return undefined;
};

/**
 * Fold an installs CSV into days. Works for the overview file (one row a
 * day) and for a dimension file such as _country (rows summed per day, with
 * per-country installs kept).
 */
export function summarizeInstalls(text) {
  const days = new Map();
  for (const r of recordsOf(text)) {
    const date = isoDate(pick(r, 'Date'));
    if (!date) continue;
    if (!days.has(date)) {
      days.set(date, { installs: 0, uninstalls: 0, updates: 0, activeDevices: 0, totalInstalls: 0, countries: {}, hasActive: false, hasTotal: false });
    }
    const d = days.get(date);
    const installs = num(pick(r, 'Daily User Installs', 'Daily Device Installs'));
    d.installs += installs;
    d.uninstalls += num(pick(r, 'Daily User Uninstalls', 'Daily Device Uninstalls'));
    d.updates += num(pick(r, 'Daily Device Upgrades'));
    const active = pick(r, 'Installs on active devices', 'Active Device Installs');
    if (active !== undefined) {
      d.activeDevices += num(active);
      d.hasActive = true;
    }
    const total = pick(r, 'Total User Installs');
    if (total !== undefined) {
      d.totalInstalls += num(total);
      d.hasTotal = true;
    }
    const country = pick(r, 'Country');
    if (country && installs) d.countries[country.toUpperCase()] = (d.countries[country.toUpperCase()] || 0) + installs;
  }
  return days;
}

/** Daily and running average rating from the ratings overview CSV. */
export function summarizeRatings(text) {
  const days = new Map();
  for (const r of recordsOf(text)) {
    const date = isoDate(pick(r, 'Date'));
    if (!date) continue;
    const total = pick(r, 'Total Average Rating');
    days.set(date, { average: total === undefined ? null : Math.round(num(total) * 100) / 100 });
  }
  return days;
}

/**
 * One month of installs for a package: the overview file when it exists,
 * else the per-country file summed. Returns { days, source } or null.
 */
export async function fetchPlayInstalls(token, bucket, pkg, yyyymm) {
  for (const dim of ['overview', 'country']) {
    const bytes = await gcsObject(token, bucket, `stats/installs/installs_${pkg}_${yyyymm}_${dim}.csv`);
    if (bytes) return { days: summarizeInstalls(decodeReport(bytes)), source: dim };
  }
  return null;
}

export async function fetchPlayRatings(token, bucket, pkg, yyyymm) {
  const bytes = await gcsObject(token, bucket, `stats/ratings/ratings_${pkg}_${yyyymm}_overview.csv`);
  return bytes ? summarizeRatings(decodeReport(bytes)) : null;
}

/** Reviews with text created or edited in the last week (Google's limit). */
export async function fetchPlayReviews(token, pkg, max = 100) {
  const out = [];
  let pageToken = null;
  for (let page = 0; page < 5 && out.length < max; page++) {
    const qs = new URLSearchParams({ maxResults: '100' });
    if (pageToken) qs.set('token', pageToken);
    const res = await fetchWithLimits(
      'google_play',
      `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(pkg)}/reviews?${qs}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!res.ok) throw await playError(res, 'Play reviews');
    const body = await res.json().catch(() => ({}));
    for (const r of body.reviews || []) {
      const c = (r.comments || []).find((x) => x.userComment)?.userComment;
      if (!c) continue;
      const secs = Number(c.lastModified?.seconds);
      out.push({
        id: r.reviewId,
        rating: c.starRating ?? null,
        title: null,
        body: c.text ? c.text.trim() : null,
        author: r.authorName || null,
        territory: c.reviewerLanguage || null,
        appVersion: c.appVersionName || null,
        createdAt: Number.isFinite(secs) ? new Date(secs * 1000).toISOString() : null,
      });
    }
    pageToken = body.tokenPagination?.nextPageToken || null;
    if (!pageToken) break;
  }
  return out;
}

function playDay(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return { year, month, day, timeZone: { id: 'America/Los_Angeles' } };
}

/** Daily crash and ANR rates. `to` is exclusive, as the API wants. */
export async function fetchPlayVitals(token, pkg, from, to) {
  const query = async (set, metrics) => {
    const res = await fetchWithLimits(
      'google_play',
      `https://playdeveloperreporting.googleapis.com/v1beta1/apps/${encodeURIComponent(pkg)}/${set}:query`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          timelineSpec: { aggregationPeriod: 'DAILY', startTime: playDay(from), endTime: playDay(to) },
          metrics,
          pageSize: 1000,
        }),
      }
    );
    if (res.status === 404) return [];
    if (!res.ok) throw await playError(res, 'Play vitals');
    const body = await res.json().catch(() => ({}));
    return body.rows || [];
  };
  const days = new Map();
  const put = (rows, map) => {
    for (const row of rows) {
      const t = row.startTime;
      if (!t?.year) continue;
      const date = `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;
      if (!days.has(date)) days.set(date, {});
      for (const m of row.metrics || []) {
        const key = map[m.metric];
        const v = m.decimalValue?.value;
        if (key && v !== undefined) days.get(date)[key] = Number(v);
      }
    }
  };
  put(await query('crashRateMetricSet', ['crashRate', 'userPerceivedCrashRate']), { crashRate: 'crashRate', userPerceivedCrashRate: 'userCrashRate' });
  put(await query('anrRateMetricSet', ['anrRate', 'userPerceivedAnrRate']), { anrRate: 'anrRate', userPerceivedAnrRate: 'userAnrRate' });
  return days;
}
