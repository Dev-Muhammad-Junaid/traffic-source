/**
 * Shared helpers for app-store data: finding the app id in what was typed
 * into "Add product", and reading the report files both stores hand out.
 */

/** "apps.apple.com/us/app/name/id6833135509", "id6833135509" or "6833135509" → "6833135509". */
export function parseAppStoreId(input) {
  const s = String(input || '').trim();
  const m = s.match(/(?:^|[/=])id(\d{5,15})(?:\D|$)/i) || s.match(/^(\d{5,15})$/);
  return m ? m[1] : null;
}

const PACKAGE = /^[a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_]+)+$/;

/** "play.google.com/store/apps/details?id=com.x.y" or "com.x.y" → "com.x.y". */
export function parsePlayPackage(input) {
  const s = String(input || '').trim();
  const fromUrl = s.match(/[?&]id=([a-zA-Z0-9._]+)/);
  const candidate = fromUrl ? fromUrl[1] : s;
  return PACKAGE.test(candidate) ? candidate : null;
}

/** "chromewebstore.google.com/detail/name/<32 letters a-p>" or the bare id → the id. */
export function parseChromeExtensionId(input) {
  const m = String(input || '').toLowerCase().match(/(?:^|[^a-z])([a-p]{32})(?:[^a-z]|$)/);
  return m ? m[1] : null;
}

export const STORE_LABELS = {
  app_store: 'App Store',
  google_play: 'Google Play',
  chrome_web_store: 'Chrome Web Store',
};

/** Stores a product kind can list on. An extension's App Store listing is its Mac (Safari) app. */
export function storesForKind(kind) {
  if (kind === 'ios_app') return ['app_store'];
  if (kind === 'android_app') return ['google_play'];
  if (kind === 'extension') return ['chrome_web_store', 'app_store'];
  return [];
}

/** The single store of an app kind (iOS, Android); null for kinds with several or none. */
export function storeForKind(kind) {
  const stores = storesForKind(kind);
  return stores.length === 1 ? stores[0] : null;
}

/** Read a store's app id from what was typed. */
export function parseStoreRef(store, input) {
  if (store === 'app_store') return parseAppStoreId(input);
  if (store === 'google_play') return parsePlayPackage(input);
  if (store === 'chrome_web_store') return parseChromeExtensionId(input);
  return null;
}

/** Store links readable from the product's own address: [{ store, ref }]. */
export function storeRefsFor(kind, domain) {
  const out = [];
  for (const store of storesForKind(kind)) {
    const ref = parseStoreRef(store, domain);
    if (ref) out.push({ store, ref });
    if (kind === 'extension' && ref) break; // the address is one listing, not both
  }
  return out;
}

/** The app id for a single-store kind (kept for callers of the iOS/Android flow). */
export function appRefFor(kind, domain) {
  return storeRefsFor(kind, domain)[0]?.ref || null;
}

/** Gunzip bytes with the platform's DecompressionStream (Workers and Node 18+). */
export async function gunzip(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Play Console reports are UTF-16 with a byte-order mark; others are UTF-8. */
export function decodeReport(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2));
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2));
  const text = new TextDecoder('utf-8').decode(b);
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** Split delimited text into rows of fields, honouring double-quoted fields. */
export function parseDelimited(text, delimiter = ',') {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"' && field === '') {
      quoted = true;
    } else if (c === delimiter) {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else {
      field += c;
    }
  }
  if (field !== '' || row.length) {
    row.push(field);
    if (row.length > 1 || row[0] !== '') rows.push(row);
  }
  return rows;
}

/** Rows as objects keyed by the header row (trimmed), so files are read by column name. */
export function recordsOf(text, delimiter = ',') {
  const [head, ...rows] = parseDelimited(text, delimiter);
  if (!head) return [];
  const keys = head.map((h) => h.trim());
  return rows.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
}

export const num = (v) => {
  const n = Number(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};

/** "12/09/2026" (Apple) or "2026-12-09" (Google) → "2026-12-09". */
export function isoDate(v) {
  const s = String(v || '').trim();
  const us = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (us) return `${us[3]}-${us[1]}-${us[2]}`;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : null;
}

export function isoDaysAgo(n, now = new Date()) {
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

export function datesBetween(from, to) {
  const out = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86400000) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}
