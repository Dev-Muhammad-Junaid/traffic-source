/**
 * Which data source each product is linked to, in one place: the tracker,
 * Search Console, Google Analytics, Bing, app stores and Cal.com. Also lists
 * properties your connected accounts have that no product uses yet, so an
 * unlinked one is easy to spot and place.
 */
import { SITE_KINDS } from './site-kinds';
import { storesForKind, STORE_LABELS } from './app-data';

const CHROME_ID = /^[a-p]{32}$/;

/** Which sources apply to a kind of product. */
export function sourcesForKind(kind) {
  const k = kind || 'website';
  return {
    tracker: k === 'website',
    gsc: k === 'website',
    ga4: k === 'website' || k === 'cal_link' || k === 'extension',
    bing: k === 'website',
    stores: storesForKind(k),
    cal: k === 'cal_link',
  };
}

/**
 * A readable name for a GA4 property. The Chrome Web Store creates one
 * property per extension and names it with the 32-letter extension ID, which
 * says nothing on its own; show the extension's product name instead.
 */
export function ga4DisplayName(name, chromeProducts = {}) {
  const raw = String(name || '').trim();
  if (CHROME_ID.test(raw)) {
    return chromeProducts[raw] ? `Chrome Web Store · ${chromeProducts[raw]}` : `Chrome Web Store extension ${raw.slice(0, 8)}…`;
  }
  return raw;
}

/** Chrome extension ID → product name, from the user's store links. */
export async function chromeProductNames(db, userId) {
  const rows = await db
    .prepare(
      `SELECT l.app_ref, s.name FROM app_links l JOIN sites s ON s.id = l.site_id
       WHERE s.user_id = ? AND l.store = 'chrome_web_store'`
    )
    .all(userId);
  return Object.fromEntries(rows.map((r) => [String(r.app_ref).toLowerCase(), r.name]));
}

export async function connectionsOverview(db, userId) {
  const sites = await db.prepare('SELECT id, name, domain, kind FROM sites WHERE user_id = ? ORDER BY name').all(userId);
  const ids = sites.map((s) => s.id);
  const inList = ids.length ? `(${ids.map(() => '?').join(',')})` : '(NULL)';
  const byId = async (sql) => {
    const rows = ids.length ? await db.prepare(sql.replace('$IDS', inList)).all(...ids) : [];
    return rows;
  };
  const gsc = await byId('SELECT site_id, gsc_property, status, last_sync_at, last_error FROM gsc_site_links WHERE site_id IN $IDS');
  const ga4 = await byId('SELECT site_id, property_id, property_name, status, last_sync_at, last_error FROM ga4_site_links WHERE site_id IN $IDS');
  const bing = await byId('SELECT site_id, bing_url, status, last_sync_at, last_error FROM bing_site_links WHERE site_id IN $IDS');
  const stores = await byId('SELECT site_id, store, app_ref, app_name, status, last_sync_at, last_error FROM app_links WHERE site_id IN $IDS');
  const cal = await byId('SELECT site_id, slug, last_event_at, last_error FROM cal_links WHERE site_id IN $IDS');
  const tracker = await byId(
    `SELECT site_id, MAX(timestamp) AS last_seen, COUNT(*) AS views FROM page_views
     WHERE site_id IN $IDS AND timestamp >= datetime('now', '-30 days') GROUP BY site_id`
  );
  const chrome = await chromeProductNames(db, userId);
  const one = (rows) => new Map(rows.map((r) => [r.site_id, r]));
  const gscBy = one(gsc);
  const ga4By = one(ga4);
  const bingBy = one(bing);
  const calBy = one(cal);
  const trackerBy = one(tracker);

  const products = sites.map((s) => {
    const kind = s.kind || 'website';
    const applies = sourcesForKind(kind);
    const g = gscBy.get(s.id);
    const a = ga4By.get(s.id);
    const b = bingBy.get(s.id);
    const c = calBy.get(s.id);
    const t = trackerBy.get(s.id);
    return {
      id: s.id,
      name: s.name,
      domain: s.domain,
      kind,
      kind_label: SITE_KINDS[kind] || 'Website',
      tracker: applies.tracker ? { linked: !!t, views_30d: t?.views || 0, last_seen: t?.last_seen || null } : null,
      gsc: applies.gsc ? (g ? { linked: true, label: g.gsc_property, status: g.status, last_sync_at: g.last_sync_at, error: g.last_error } : { linked: false }) : null,
      ga4: applies.ga4
        ? a
          ? { linked: true, label: ga4DisplayName(a.property_name || a.property_id, chrome), property_id: a.property_id, status: a.status, last_sync_at: a.last_sync_at, error: a.last_error }
          : { linked: false }
        : null,
      bing: applies.bing ? (b ? { linked: true, label: b.bing_url, status: b.status, last_sync_at: b.last_sync_at, error: b.last_error } : { linked: false }) : null,
      stores: applies.stores.map((store) => {
        const l = stores.find((x) => x.site_id === s.id && x.store === store);
        return l
          ? { store, store_label: kind === 'extension' && store === 'app_store' ? 'Mac App Store (Safari)' : STORE_LABELS[store], linked: true, label: l.app_name || l.app_ref, ref: l.app_ref, status: l.status, last_sync_at: l.last_sync_at, error: l.last_error }
          : { store, store_label: kind === 'extension' && store === 'app_store' ? 'Mac App Store (Safari)' : STORE_LABELS[store], linked: false };
      }),
      cal: applies.cal ? (c ? { linked: true, label: `/go/${c.slug}`, last_event_at: c.last_event_at, error: c.last_error } : { linked: false }) : null,
    };
  });

  const missing = [];
  for (const p of products) {
    const add = (source, href) => missing.push({ product_id: p.id, product: p.name, source, href });
    if (p.gsc && !p.gsc.linked) add('Search Console', `/analytics/${p.id}/gsc`);
    if (p.ga4 && !p.ga4.linked) add('Google Analytics', `/analytics/${p.id}/ga4`);
    if (p.bing && !p.bing.linked) add('Bing', `/analytics/${p.id}/bing`);
    for (const st of p.stores.filter((x) => !x.linked)) add(st.store_label, `/analytics/${p.id}/settings`);
    if (p.tracker && !p.tracker.linked) add('Tracking snippet', `/analytics/${p.id}/settings#tracking`);
  }

  return {
    products,
    missing,
    used: {
      gsc: new Set(gsc.map((r) => r.gsc_property)),
      ga4: new Set(ga4.map((r) => String(r.property_id))),
      bing: new Set(bing.map((r) => String(r.bing_url).toLowerCase())),
    },
    chrome,
  };
}

/** Properties an account can read that no product is linked to. */
export function unlinkedProperties({ gscProperties = [], ga4Properties = [], bingSites = [] }, used, chrome = {}) {
  return {
    gsc: gscProperties.filter((p) => !used.gsc.has(p)).sort(),
    ga4: ga4Properties
      .filter((p) => !used.ga4.has(String(p.id)))
      .map((p) => ({ id: p.id, name: ga4DisplayName(p.name, chrome), account: p.account }))
      .sort((a, b) => a.account.localeCompare(b.account) || a.name.localeCompare(b.name)),
    bing: bingSites.filter((u) => !used.bing.has(String(u).toLowerCase())).sort(),
  };
}
