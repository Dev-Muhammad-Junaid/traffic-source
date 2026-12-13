/** What a tracked property is. Stored in sites.kind; 'website' is the default. */
export const SITE_KINDS = {
  website: 'Website',
  extension: 'Browser extension',
  cal_link: 'Cal.com link',
  ios_app: 'iOS app',
  android_app: 'Android app',
};

// Older names still accepted from API callers.
const ALIASES = { chrome_extension: 'extension', safari_extension: 'extension' };

export function normalizeSiteKind(value) {
  const raw = String(value || 'website').trim().toLowerCase();
  const key = ALIASES[raw] || raw;
  return Object.prototype.hasOwnProperty.call(SITE_KINDS, key) ? key : null;
}

/**
 * A product's address as people read it. Store links are long, so they show
 * as the store and the listing's name: "Chrome Web Store · distract".
 */
export function displayAddress(domain, { kind, stores } = {}) {
  const base = storeAddress(domain);
  // An extension on both stores lists both: "Chrome + Safari · distract".
  const linked = EXTENSION_STORES.filter(([store]) => (stores || []).includes(store));
  if (kind === 'extension' && linked.length > 1) {
    const label = base.includes(' · ') ? base.slice(base.indexOf(' · ') + 3) : base;
    return `${linked.map(([, name]) => name).join(' + ')} · ${label}`;
  }
  return base;
}

const EXTENSION_STORES = [
  ['chrome_web_store', 'Chrome'],
  ['app_store', 'Safari'],
];

function storeAddress(domain) {
  const raw = String(domain || '').trim();
  if (!raw) return '';
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return raw;
  }
  const host = url.hostname.replace(/^www\./, '').toLowerCase();
  const parts = url.pathname.split('/').filter(Boolean);

  if (host === 'chromewebstore.google.com' || host === 'chrome.google.com') {
    const i = parts.indexOf('detail');
    const after = i >= 0 ? parts.slice(i + 1) : parts;
    const name = after.find((p) => !/^[a-p]{32}$/.test(p));
    const id = after.find((p) => /^[a-p]{32}$/.test(p));
    return `Chrome Web Store · ${name || (id ? `${id.slice(0, 8)}…` : 'listing')}`;
  }
  if (host === 'apps.apple.com' || host === 'itunes.apple.com') {
    const appI = parts.indexOf('app');
    const slug = appI >= 0 && parts[appI + 1] && !/^id\d+$/.test(parts[appI + 1]) ? parts[appI + 1] : null;
    const id = (parts.find((p) => /^id\d+$/.test(p)) || '').replace(/^id/, '');
    return `App Store · ${slug || (id ? `id ${id}` : 'app')}`;
  }
  if (host === 'play.google.com') {
    return `Google Play · ${url.searchParams.get('id') || 'app'}`;
  }
  if (/^id\d{5,15}$/i.test(raw) || /^\d{5,15}$/.test(raw)) return `App Store · id ${raw.replace(/^id/i, '')}`;
  if (/^[a-p]{32}$/.test(raw)) return `Chrome Web Store · ${raw.slice(0, 8)}…`;
  return `${host}${url.pathname.replace(/\/+$/, '')}`;
}
