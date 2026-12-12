/**
 * App Store Connect for iOS app products.
 *
 * One team API key (issuer id, key id, .p8) covers every app on the account.
 * Admin is the simplest role: Finance or Sales can read sales reports but not
 * customer reviews. The key and vendor number live in app_settings; the .p8
 * is encrypted.
 *
 *  - Daily SALES / SUMMARY report (one per day for the whole account, ready by
 *    ~8am Pacific the next day): first-time downloads, re-downloads, updates,
 *    in-app purchases, refunds and proceeds per app, by country. Apple sends
 *    404 when nothing sold that day, which means zero, not an error.
 *  - Customer reviews per app.
 *  - Average rating and count from the public iTunes lookup.
 */
import { getDb } from './db';
import { encrypt, decrypt } from './crypto';
import { signEs256 } from './jwt';
import { fetchWithLimits } from './rate-limit';
import { gunzip, decodeReport, recordsOf, num, isoDate } from './app-data';

const API = 'https://api.appstoreconnect.apple.com';
const KEYS = ['asc_issuer_id', 'asc_key_id', 'asc_private_key', 'asc_vendor_number'];

export async function getAppStoreCredentials() {
  const db = await getDb();
  const rows = await db
    .prepare(`SELECT key, value FROM app_settings WHERE key IN (${KEYS.map(() => '?').join(',')})`)
    .all(...KEYS);
  const v = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  if (!v.asc_issuer_id || !v.asc_key_id || !v.asc_private_key) return null;
  let privateKey;
  try {
    privateKey = decrypt(v.asc_private_key);
  } catch {
    return null;
  }
  return { issuerId: v.asc_issuer_id, keyId: v.asc_key_id, privateKey, vendorNumber: v.asc_vendor_number || null };
}

export async function saveAppStoreCredentials({ issuerId, keyId, privateKey, vendorNumber }) {
  const db = await getDb();
  const values = {
    asc_issuer_id: issuerId,
    asc_key_id: keyId,
    asc_private_key: encrypt(privateKey),
    asc_vendor_number: vendorNumber || '',
  };
  for (const [key, value] of Object.entries(values)) {
    await db
      .prepare(
        `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
      )
      .run(key, value);
  }
}

export async function clearAppStoreCredentials() {
  const db = await getDb();
  await db.prepare(`DELETE FROM app_settings WHERE key IN (${KEYS.map(() => '?').join(',')})`).run(...KEYS);
}

/** Check the shape of what was pasted before calling Apple. Returns cleaned values. */
export function cleanAppStoreInput(body = {}) {
  const issuerId = String(body.issuerId || '').trim();
  const keyId = String(body.keyId || '').trim().toUpperCase();
  const privateKey = String(body.privateKey || '').trim();
  const vendorNumber = String(body.vendorNumber || '').trim();
  if (!/^[0-9a-f-]{36}$/i.test(issuerId)) throw new Error('The issuer ID looks like 57246542-96fe-1a63-e053-0824d011072a');
  if (!/^[A-Z0-9]{10}$/.test(keyId)) throw new Error('The key ID is 10 letters and digits, like 2X9R4HXF34');
  if (!/BEGIN PRIVATE KEY/.test(privateKey)) throw new Error('Paste the whole .p8 file, including the BEGIN and END lines');
  if (vendorNumber && !/^\d{6,12}$/.test(vendorNumber)) throw new Error('The vendor number is digits only, from Payments and Financial Reports');
  return { issuerId, keyId, privateKey, vendorNumber };
}

/** A token for App Store Connect. Apple allows at most 20 minutes. */
export async function appStoreToken(creds, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  return signEs256(creds.privateKey, { kid: creds.keyId }, { iss: creds.issuerId, iat, exp: iat + 15 * 60, aud: 'appstoreconnect-v1' });
}

async function ascError(res) {
  const body = await res.json().catch(() => null);
  const e = body?.errors?.[0];
  const detail = e ? `${e.title || ''}${e.detail ? `: ${e.detail}` : ''}` : `HTTP ${res.status}`;
  if (res.status === 401) return new Error(`App Store Connect refused the key (${detail}). Check the issuer ID, key ID and .p8 file.`);
  if (res.status === 403) return new Error(`The key's role can't do this (${detail}). Use a key with the Admin role.`);
  return new Error(`App Store Connect: ${detail}`);
}

/** GET a JSON resource. `token` is reused across one sync run. */
export async function ascGet(token, path) {
  const res = await fetchWithLimits('app_store', `${API}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw await ascError(res);
  return res.json();
}

/** Every app on the account: id, name, bundle id and SKU. */
export async function listAppStoreApps(token) {
  const out = [];
  let path = '/v1/apps?limit=200&fields[apps]=name,bundleId,sku';
  for (let page = 0; path && page < 10; page++) {
    const body = await ascGet(token, path);
    for (const a of body.data || []) {
      out.push({ id: a.id, name: a.attributes?.name, bundleId: a.attributes?.bundleId, sku: a.attributes?.sku });
    }
    const next = body.links?.next;
    path = next ? next.replace(API, '') : null;
  }
  return out;
}

/**
 * The daily summary sales report for one date, as records keyed by column
 * name. Returns [] when Apple has no report (404: nothing sold that day).
 */
export async function fetchSalesReport(token, vendorNumber, date) {
  const qs = new URLSearchParams({
    'filter[frequency]': 'DAILY',
    'filter[reportType]': 'SALES',
    'filter[reportSubType]': 'SUMMARY',
    'filter[vendorNumber]': vendorNumber,
    'filter[reportDate]': date,
    'filter[version]': '1_0',
  });
  const res = await fetchWithLimits('app_store', `${API}/v1/salesReports?${qs}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/a-gzip' },
  });
  if (res.status === 404) return [];
  if (!res.ok) throw await ascError(res);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const text = decodeReport(bytes[0] === 0x1f && bytes[1] === 0x8b ? await gunzip(bytes) : bytes);
  return recordsOf(text, '\t');
}

// Product Type Identifier groups (developer.apple.com, product-type-identifiers).
const DOWNLOAD = new Set(['1', '1F', '1T', 'F1', '1E', '1EP', '1EU', '1-B', 'F1-B']);
const REDOWNLOAD = new Set(['3', '3F']);
const UPDATE = new Set(['7', '7F', '7T', 'F7']);
const IN_APP = new Set(['IA1', 'IA1-M', 'FI1', 'IA9', 'IA9-M', 'IAY', 'IAY-M', '1AY']);

const col = (r, ...names) => {
  for (const n of names) if (r[n] !== undefined) return r[n];
  return undefined;
};

/**
 * Fold one day's sales rows into per-app totals keyed by Apple ID. App rows
 * carry the app's Apple ID; in-app purchase rows carry the purchase's own id
 * and name their app by SKU in Parent Identifier, so `skuToId` maps them back.
 */
export function summarizeSales(rows, skuToId = new Map()) {
  const skus = new Map(skuToId);
  for (const r of rows) {
    const type = String(col(r, 'Product Type Identifier') || '').trim();
    if (DOWNLOAD.has(type) || REDOWNLOAD.has(type) || UPDATE.has(type)) {
      const sku = col(r, 'SKU');
      const id = col(r, 'Apple Identifier');
      if (sku && id && !skus.has(sku)) skus.set(sku, String(id));
    }
  }

  const apps = new Map();
  const get = (id) => {
    if (!apps.has(id)) apps.set(id, { installs: 0, redownloads: 0, updates: 0, iapUnits: 0, refunds: 0, proceeds: {}, countries: {}, date: null });
    return apps.get(id);
  };

  for (const r of rows) {
    const type = String(col(r, 'Product Type Identifier') || '').trim();
    const units = num(col(r, 'Units'));
    const isApp = DOWNLOAD.has(type) || REDOWNLOAD.has(type) || UPDATE.has(type);
    const id = isApp ? String(col(r, 'Apple Identifier') || '') : skus.get(col(r, 'Parent Identifier')) || null;
    if (!id) continue;
    const a = get(id);
    a.date = a.date || isoDate(col(r, 'Begin Date'));
    if (units < 0) a.refunds += -units;
    if (DOWNLOAD.has(type)) {
      a.installs += units;
      const cc = String(col(r, 'Country Code') || '').toUpperCase();
      if (cc) a.countries[cc] = (a.countries[cc] || 0) + units;
    } else if (REDOWNLOAD.has(type)) a.redownloads += units;
    else if (UPDATE.has(type)) a.updates += units;
    else if (IN_APP.has(type)) a.iapUnits += units;
    const perUnit = num(col(r, 'Developer Proceeds', 'Developer Proceeds (per unit)'));
    const cur = String(col(r, 'Currency of Proceeds') || '').toUpperCase();
    if (perUnit && cur) a.proceeds[cur] = Math.round(((a.proceeds[cur] || 0) + perUnit * units) * 100) / 100;
  }
  return apps;
}

/** Newest customer reviews for an app (up to `limit`). */
export async function fetchAppStoreReviews(token, appId, limit = 50) {
  const body = await ascGet(token, `/v1/apps/${encodeURIComponent(appId)}/customerReviews?sort=-createdDate&limit=${Math.min(limit, 200)}`);
  return (body.data || []).map((r) => ({
    id: r.id,
    rating: r.attributes?.rating ?? null,
    title: r.attributes?.title ?? null,
    body: r.attributes?.body ?? null,
    author: r.attributes?.reviewerNickname ?? null,
    territory: r.attributes?.territory ?? null,
    createdAt: r.attributes?.createdDate ?? null,
  }));
}

function decodeEntities(s) {
  return String(s)
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/**
 * Name, icon and rating from a public App Store page. Exported for tests.
 * The page's JSON-LD carries the rating (only once an app has ratings) and
 * the app icon, which Apple's image server serves square at any size.
 */
export function parseAppStorePage(html) {
  const s = String(html || '');
  const title = s.match(/<meta property="og:title" content="([^"]+)"/i);
  const image = s.match(/<meta property="og:image" content="([^"]+)"/i);
  const rating = s.match(/"aggregateRating":\{[^}]*\}/);
  if (!title && !image) return null;

  let average = null;
  let count = null;
  if (rating) {
    try {
      const r = JSON.parse(rating[0].slice('"aggregateRating":'.length));
      const value = Number(r.ratingValue);
      const n = Number(r.ratingCount ?? r.reviewCount);
      if (Number.isFinite(value)) average = Math.round(value * 100) / 100;
      if (Number.isFinite(n)) count = n;
    } catch {
      // Malformed JSON-LD: no rating this time.
    }
  }

  // The app's own icon is the "image" of the page's JSON-LD; the share image is
  // usually a placeholder card. Apple's image server sizes it from the path.
  const ldImage = s.match(/"image":"(https:\/\/is\d-ssl\.mzstatic\.com\/image\/thumb\/[^"]*\/AppIcon[^"]*)"/);
  const candidate = ldImage ? ldImage[1] : image ? decodeEntities(image[1]) : '';
  const icon = /\/AppIcon[^/]*\.(png|jpe?g)\/\d+x\d+\w*\.(png|jpe?g|webp)$/i.test(candidate)
    ? candidate.replace(/\/\d+x\d+\w*\.(png|jpe?g|webp)$/i, '/512x512bb.png')
    : null;

  return {
    name: title ? decodeEntities(title[1]).replace(/\s*(App\s*)?-\s*App Store$/i, '').replace(/^\u200e/, '').trim() || null : null,
    icon,
    average,
    count,
  };
}

/**
 * Average rating and rating count in one storefront, from the public App
 * Store page. (The itunes.apple.com lookup API answers 403 to Cloudflare
 * Workers, so it can't be used from production.)
 */
export async function fetchAppStoreRating(appId, country = 'us') {
  const res = await fetchWithLimits(
    'itunes',
    `https://apps.apple.com/${country}/app/id${encodeURIComponent(appId)}`,
    {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    },
    { retries: 1 }
  );
  if (!res.ok) return null;
  return parseAppStorePage(await res.text());
}
