/**
 * Link products to their data sources without anyone picking properties:
 * Search Console by domain, Google Analytics by name (or, for an extension,
 * by the Chrome Web Store property named after its ID), Bing by host, and
 * store listings by ID. Runs when a product is added and once a day, so a
 * property created later (a new Search Console domain, a Bing import) is
 * picked up on its own. A source is linked only when exactly one property
 * matches; anything ambiguous stays for a person to choose.
 */
import { getUserConnection, getDecryptedRefreshToken, refreshAccessToken, listGscProperties, linkSiteProperty } from './gsc';
import { getGa4Connection, ga4AccessTokenForUser, listGa4Properties, linkGa4Property } from './ga4';
import { getBingApiKey } from './bing';
import { autoLinkSites as autoLinkBing } from './bing-sync';
import { autoLinkApps } from './app-sync';
import { sourcesForKind } from './connections';

export function normalizeHost(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/^sc-domain:/, '')
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/.*$/, '')
    .trim();
}

/** The Search Console property for a domain: a domain property first, then an exact URL-prefix one. */
export function matchGscProperty(properties, domain) {
  const host = normalizeHost(domain);
  if (!host || !host.includes('.')) return null;
  const domainProps = properties.filter((p) => p.startsWith('sc-domain:') && (host === normalizeHost(p) || host.endsWith(`.${normalizeHost(p)}`)));
  if (domainProps.length) return domainProps.sort((a, b) => b.length - a.length)[0];
  const prefix = properties.filter((p) => !p.startsWith('sc-domain:') && normalizeHost(p) === host);
  return prefix.length === 1 ? prefix[0] : null;
}

/**
 * The GA4 property for a product: an extension's Chrome Web Store property
 * (named by its ID), or a property named like the product or its domain.
 * Null unless exactly one matches.
 */
export function matchGa4Property(properties, site, chromeIds = []) {
  const kind = site.kind || 'website';
  if (kind === 'extension') {
    const hits = properties.filter((p) => chromeIds.includes(String(p.name).toLowerCase()));
    return hits.length === 1 ? hits[0] : null;
  }
  const host = normalizeHost(site.domain);
  const stem = host.split('.')[0];
  // getclaimbite.com → claimbite, snapdownapp.com → snapdown.
  const core = stem.replace(/^(get|try|use|my|go)(?=.{4,})/, '').replace(/(?<=.{4,})(app|hq)$/, '');
  const names = new Set([host, stem, core, String(site.name || '').toLowerCase().trim(), String(site.name || '').toLowerCase().replace(/\s+/g, '')].filter((n) => n && n.length >= 3));
  const hits = properties.filter((p) => {
    const n = String(p.name).toLowerCase().trim();
    return names.has(n) || names.has(n.replace(/\s+/g, '')) || names.has(normalizeHost(n));
  });
  return hits.length === 1 ? hits[0] : null;
}

/** Link every unlinked product of one user. Returns what was linked and any account errors. */
export async function autoLinkProducts(db, userId) {
  const result = { linked: [], errors: {} };
  const sites = await db.prepare('SELECT id, name, domain, kind FROM sites WHERE user_id = ?').all(userId);
  if (!sites.length) return result;
  const has = async (table) => new Set((await db.prepare(`SELECT site_id FROM ${table}`).all()).map((r) => r.site_id));

  // Store listings first: an extension's Chrome ID is what finds its Analytics property.
  try {
    for (const siteId of await autoLinkApps(db, { userId })) result.linked.push({ site_id: siteId, source: 'store' });
  } catch (err) {
    result.errors.stores = err.message;
  }

  const gscLinked = await has('gsc_site_links');
  const wantGsc = sites.filter((s) => sourcesForKind(s.kind).gsc && !gscLinked.has(s.id));
  if (wantGsc.length) {
    try {
      const conn = await getUserConnection(userId);
      if (conn) {
        const token = await refreshAccessToken(getDecryptedRefreshToken(conn));
        const props = (await listGscProperties(token)).map((p) => p.siteUrl);
        for (const s of wantGsc) {
          const match = matchGscProperty(props, s.domain);
          if (!match) continue;
          await linkSiteProperty(s.id, match);
          result.linked.push({ site_id: s.id, source: 'gsc', property: match });
        }
      }
    } catch (err) {
      result.errors.gsc = err.message;
    }
  }

  const ga4Linked = await has('ga4_site_links');
  const wantGa4 = sites.filter((s) => sourcesForKind(s.kind).ga4 && !ga4Linked.has(s.id));
  if (wantGa4.length) {
    try {
      if (await getGa4Connection(userId)) {
        const props = await listGa4Properties(await ga4AccessTokenForUser(userId));
        const taken = new Set((await db.prepare('SELECT property_id FROM ga4_site_links').all()).map((r) => String(r.property_id)));
        const free = props.filter((p) => !taken.has(String(p.id)));
        for (const s of wantGa4) {
          const refs = (await db.prepare("SELECT app_ref FROM app_links WHERE site_id = ? AND store = 'chrome_web_store'").all(s.id)).map((r) => String(r.app_ref).toLowerCase());
          const fromDomain = String(s.domain).match(/[a-p]{32}/);
          if (fromDomain) refs.push(fromDomain[0]);
          const match = matchGa4Property(free, s, refs);
          if (!match) continue;
          await linkGa4Property(s.id, match.id, match.name);
          taken.add(String(match.id));
          result.linked.push({ site_id: s.id, source: 'ga4', property: match.id });
        }
      }
    } catch (err) {
      result.errors.ga4 = err.message;
    }
  }

  try {
    if (await getBingApiKey()) {
      const bingLinked = await has('bing_site_links');
      for (const l of await autoLinkBing(userId)) {
        if (!bingLinked.has(l.id)) result.linked.push({ site_id: l.id, source: 'bing', property: l.bingUrl });
      }
    }
  } catch (err) {
    result.errors.bing = err.message;
  }
  return result;
}
