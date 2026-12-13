/**
 * Links and authority: backlinks from Bing Webmaster (free, the only search
 * engine that shares its link graph through an API), Domain Rating from
 * Ahrefs' free endpoint, Open PageRank's 0–10 score and referring-domain
 * count, and checks of the listing pages you keep (directories, review sites,
 * launch sites) for a live link back.
 */
import { bingGet } from './bing';
import { fetchWithLimits } from './rate-limit';

export function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return String(url || '').replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].toLowerCase();
  }
}

/** True for a link to the home page rather than a deeper page ("deep link"). */
export function isHomeUrl(url) {
  try {
    const u = new URL(url);
    return u.pathname === '/' || u.pathname === '';
  } catch {
    return false;
  }
}

/**
 * Backlink stats from stored link rows (source_url, target_url, source_domain).
 * Deep-link share is the part of links that point past the home page; natural
 * link profiles have plenty, profiles built only from directories have few.
 */
export function linkStats(rows) {
  const domains = new Map();
  const targets = new Map();
  let deep = 0;
  for (const r of rows) {
    const d = domains.get(r.source_domain) || { domain: r.source_domain, links: 0, first_seen_at: r.first_seen_at };
    d.links += 1;
    if (r.first_seen_at < d.first_seen_at) d.first_seen_at = r.first_seen_at;
    domains.set(r.source_domain, d);
    targets.set(r.target_url, (targets.get(r.target_url) || 0) + 1);
    if (!isHomeUrl(r.target_url)) deep += 1;
  }
  return {
    backlinks: rows.length,
    referring_domains: domains.size,
    linked_pages: targets.size,
    deep_link_pct: rows.length ? Math.round((deep / rows.length) * 100) : null,
    domains: [...domains.values()].sort((a, b) => b.links - a.links),
    top_targets: [...targets.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([url, links]) => ({ url, links })),
  };
}

// ───── Bing backlinks ─────

/** Pages on the site with inbound links, then the linking pages of the most-linked ones. */
export async function fetchBingBacklinks(siteUrl, { maxCountPages = 3, maxTargets = 15, maxLinkPages = 2, deadline = Infinity } = {}) {
  const targets = [];
  for (let page = 0; page < maxCountPages; page++) {
    const d = await bingGet('GetLinkCounts', { siteUrl, page }, undefined, { raw: true });
    for (const l of d?.Links || []) if (l?.Url) targets.push({ url: l.Url, count: l.Count || 0 });
    if (!d || page + 1 >= (d.TotalPages || 0) || Date.now() > deadline) break;
  }
  targets.sort((a, b) => b.count - a.count);
  const links = [];
  for (const t of targets.slice(0, maxTargets)) {
    for (let page = 0; page < maxLinkPages; page++) {
      if (Date.now() > deadline) break;
      const d = await bingGet('GetUrlLinks', { siteUrl, link: t.url, page }, undefined, { raw: true });
      for (const l of d?.Details || []) {
        if (l?.Url) links.push({ source_url: l.Url, target_url: t.url, anchor: (l.AnchorText || '').slice(0, 200) });
      }
      if (!d || page + 1 >= (d.TotalPages || 0)) break;
    }
  }
  return { targets, links };
}

export async function storeBacklinks(db, siteId, ownHost, links) {
  const statements = [];
  for (const l of links) {
    const source = domainOf(l.source_url);
    if (!source || source === ownHost || source.endsWith(`.${ownHost}`)) continue;
    statements.push({
      sql: `INSERT INTO backlinks (site_id, source_url, target_url, source_domain, anchor) VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(site_id, source_url, target_url) DO UPDATE SET anchor = excluded.anchor, last_seen_at = datetime('now')`,
      params: [siteId, l.source_url, l.target_url, source, l.anchor || null],
    });
  }
  if (statements.length) await db.batch(statements);
  return statements.length;
}

// ───── authority scores ─────

/** Ahrefs Domain Rating from the free public endpoint (needs a free key; show "Domain Rating by Ahrefs"). */
export async function fetchAhrefsDr(domain, key) {
  const url = `https://api.ahrefs.com/v3/public/domain-rating-free?target=${encodeURIComponent(domain)}`;
  const res = await fetchWithLimits('site_fetch', url, { headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' } }, { retries: 1, timeoutMs: 15000 });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || body?.message || `Ahrefs answered ${res.status}`);
  const dr = body?.domain_rating?.domain_rating;
  return dr == null ? null : Number(dr);
}

/** Open PageRank (Keywords Everywhere): a 0–10 score and referring domains, from Common Crawl's link graph. */
export async function fetchOpenPageRank(domains, key) {
  const res = await fetchWithLimits(
    'openpagerank',
    'https://openpagerank.keywordseverywhere.com/v1/domains/bulk',
    { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ domains: domains.slice(0, 100) }) },
    { retries: 1, timeoutMs: 20000 }
  );
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || body?.message || `Open PageRank answered ${res.status}`);
  const out = {};
  for (const r of body.results || []) {
    out[String(r.domain || '').toLowerCase()] = { page_rank: r.open_page_rank ?? null, referring_domains: r.referring_domains ?? null, rank: r.rank ?? null };
  }
  return out;
}

// ───── listings ─────

/** Where a product is usually listed, by kind. Directories and review sites are also what AI answers cite. */
export const SUGGESTED_LISTINGS = {
  website: [
    ['Product Hunt', 'https://www.producthunt.com/'],
    ['G2', 'https://www.g2.com/'],
    ['Capterra', 'https://www.capterra.com/'],
    ['AlternativeTo', 'https://alternativeto.net/'],
    ['SaaSHub', 'https://www.saashub.com/'],
    ['Crunchbase', 'https://www.crunchbase.com/'],
    ['LinkedIn company page', 'https://www.linkedin.com/'],
    ['Reddit (a helpful post or answer)', 'https://www.reddit.com/'],
    ['Indie Hackers', 'https://www.indiehackers.com/'],
    ['BetaList', 'https://betalist.com/'],
  ],
  extension: [
    ['Product Hunt', 'https://www.producthunt.com/'],
    ['AlternativeTo', 'https://alternativeto.net/'],
    ['SaaSHub', 'https://www.saashub.com/'],
    ['Reddit (a helpful post or answer)', 'https://www.reddit.com/'],
    ['Microsoft Edge Add-ons', 'https://microsoftedge.microsoft.com/addons/'],
    ['Firefox Add-ons', 'https://addons.mozilla.org/'],
    ['Your website page for the extension', null],
  ],
  ios_app: [
    ['Product Hunt', 'https://www.producthunt.com/'],
    ['AlternativeTo', 'https://alternativeto.net/'],
    ['Reddit (a helpful post or answer)', 'https://www.reddit.com/'],
    ['Your website page for the app', null],
  ],
  android_app: [
    ['Product Hunt', 'https://www.producthunt.com/'],
    ['AlternativeTo', 'https://alternativeto.net/'],
    ['Your website page for the app', null],
  ],
  cal_link: [
    ['LinkedIn profile', 'https://www.linkedin.com/'],
    ['Your website contact page', null],
  ],
};

/**
 * Whether a listing page links to you, and whether that link passes value.
 * targets: hosts or URL fragments that count as yours.
 */
export function listingLink(html, targets) {
  const page = String(html || '');
  let found = null;
  for (const m of page.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
    const href = m[1].toLowerCase();
    if (!targets.some((t) => href.includes(t))) continue;
    const rel = (/rel\s*=\s*["']([^"']*)["']/i.exec(m[0])?.[1] || '').toLowerCase();
    const nofollow = /nofollow|ugc|sponsored/.test(rel);
    if (!found || (found.nofollow && !nofollow)) found = { href: m[1], nofollow };
  }
  const mentioned = !found && targets.some((t) => page.toLowerCase().includes(t));
  return { has_link: !!found, nofollow: found ? found.nofollow : null, mentioned };
}

export async function checkListing(url, targets) {
  const res = await fetchWithLimits(
    'site_fetch',
    url,
    { headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', accept: 'text/html' }, redirect: 'follow' },
    { retries: 1, timeoutMs: 15000, budgetMs: 20000 }
  );
  if (res.status === 404 || res.status === 410) return { check_status: 'not_found', has_link: 0, nofollow: null };
  if (res.status >= 400) return { check_status: res.status === 403 || res.status === 429 ? 'blocked' : 'error', has_link: null, nofollow: null };
  const html = (await res.text()).slice(0, 3_000_000);
  const link = listingLink(html, targets);
  return {
    check_status: link.has_link ? 'live' : link.mentioned ? 'mention' : 'no_link',
    has_link: link.has_link ? 1 : 0,
    nofollow: link.nofollow == null ? null : link.nofollow ? 1 : 0,
  };
}
