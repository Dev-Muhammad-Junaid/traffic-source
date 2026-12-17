/**
 * App Store Optimization (ASO) for iOS apps and the Mac App Store (Safari)
 * versions of extensions.
 *
 *  - Ranks: the App Store's own web search (apps.apple.com/{country}/{iphone|mac}/search)
 *    lists the top 12 results in the order the store uses, with each app's
 *    name, subtitle and rating. It answers Cloudflare Workers, so the daily run
 *    reads it per keyword and country: the first country daily, the others
 *    once a week each, spread over the days. Ads are skipped.
 *  - Deeper ranks (up to 200) come from Apple's Search API, which refuses
 *    Cloudflare but allows browsers (CORS), so the dashboard reads them in the
 *    browser and posts them back. Its order is close to the store's, not equal.
 *  - Listing: title, subtitle and the private 100-character keyword field per
 *    locale, from App Store Connect (the team key already used for sales).
 *  - Ideas: words and pairs the apps ranking for your keywords use in their
 *    names and subtitles that you don't track yet.
 */
import { fetchWithLimits, isRateLimitError } from './rate-limit';
import { getAppStoreCredentials, appStoreToken, ascGet } from './app-store';

export const MAX_KEYWORDS = 30;
export const MAX_COUNTRIES = 10;
export const FILL_COUNTRIES = ['us', 'gb', 'ca', 'au', 'in', 'ae', 'sa', 'de', 'fr', 'sg'];
export const LIMITS = { name: 30, subtitle: 30, keywords: 100 };
export const LISTING_DAYS = 7;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'for', 'of', 'to', 'in', 'on', 'with', 'by', 'at', 'from', 'your', 'my', 'app', 'apps', 'free', 'pro', 'lite', '&', '-', 'is', 'it', 'you', 'all', 'one', 'new']);
const LIVE = new Set(['READY_FOR_SALE', 'READY_FOR_DISTRIBUTION']);

const todayIso = (now = new Date()) => now.toISOString().slice(0, 10);
function addDays(iso, n) {
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// ───── targets, keywords, countries ─────

/** Which App Store app a product ranks as: an iPhone app, or the Mac App Store version of an extension. */
export function asoTarget(site, links = []) {
  const kind = site.kind || 'website';
  const link = links.find((l) => l.store === 'app_store' && /^\d{6,12}$/.test(String(l.app_ref)));
  if (!link) return null;
  if (kind === 'ios_app') return { app_id: String(link.app_ref), platform: 'iphone', name: link.app_name || site.name };
  if (kind === 'extension') return { app_id: String(link.app_ref), platform: 'mac', name: link.app_name || site.name };
  return null;
}

export function normalizeKeyword(raw) {
  const k = String(raw || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}&'\- ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return k.length >= 2 && k.length <= 60 ? k : null;
}

export function parseKeywords(text) {
  const out = [];
  for (const part of String(text || '').split(/[\n,;]+/)) {
    const k = normalizeKeyword(part);
    if (k && !out.includes(k)) out.push(k);
  }
  return out;
}

export function parseCountries(input) {
  const list = Array.isArray(input) ? input : String(input || '').split(/[\s,;]+/);
  const out = [];
  for (const c of list) {
    const code = String(c || '').trim().toLowerCase();
    if (/^[a-z]{2}$/.test(code) && !out.includes(code)) out.push(code);
  }
  return out.slice(0, MAX_COUNTRIES);
}

/** The app's own top download countries first, then the biggest markets, ten in all. */
export function defaultCountries(topCountries = []) {
  return parseCountries([...topCountries, ...FILL_COUNTRIES]);
}

/** Countries to read today: the first every day, each other one once a week, spread over the week. */
export function dueCountries(countries, date = todayIso()) {
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000);
  return countries.filter((_, i) => i === 0 || (day + i) % 7 === 0);
}

// ───── App Store web search ─────

function findShelf(o) {
  if (!o || typeof o !== 'object') return null;
  if (o.impressionMetrics?.fields?.id === 'search-results' && Array.isArray(o.items)) return o;
  for (const v of Object.values(o)) {
    const hit = findShelf(v);
    if (hit) return hit;
  }
  return null;
}

/** Results from an App Store web search page, in order. null when the page has no readable results. */
export function parseSearchPage(html) {
  const m = String(html || '').match(/<script[^>]*id="serialized-server-data"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  let data;
  try {
    data = JSON.parse(m[1]);
  } catch {
    return null;
  }
  const shelf = findShelf(data);
  if (!shelf) return /"search-results"/.test(m[1]) ? null : [];
  return shelf.items
    .map((item) => {
      const l = item?.lockup || {};
      if (!l.adamId) return null;
      return {
        id: String(l.adamId),
        name: l.title || '',
        subtitle: l.subtitle || '',
        rating: typeof l.rating === 'number' ? Math.round(l.rating * 10) / 10 : null,
        rating_count: l.ratingCount || '',
        ad: item.resultType ? item.resultType !== 'content' : /ad/i.test(String(item.$kind || '')),
      };
    })
    .filter(Boolean);
}

/** Position among the organic results (ads skipped), or null when not there. */
export function rankIn(results, appId) {
  const organic = (results || []).filter((r) => !r.ad);
  const i = organic.findIndex((r) => r.id === String(appId));
  return i >= 0 ? i + 1 : null;
}

export async function searchStore(term, country, platform = 'iphone') {
  const url = `https://apps.apple.com/${encodeURIComponent(country)}/${platform === 'mac' ? 'mac' : 'iphone'}/search?term=${encodeURIComponent(term)}`;
  const res = await fetchWithLimits('app_search', url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' } }, { retries: 1, timeoutMs: 20000, budgetMs: 30000 });
  if (!res.ok) throw new Error(`App Store search answered ${res.status}`);
  const results = parseSearchPage(await res.text());
  if (!results) throw new Error('The App Store search page changed; its results could not be read');
  return results;
}

// Apple storefront ids for the autocomplete endpoint (X-Apple-Store-Front).
export const STOREFRONTS = { us: 143441, gb: 143444, ca: 143455, au: 143460, in: 143467, ae: 143481, sa: 143479, de: 143443, fr: 143442, sg: 143464, ie: 143449, nz: 143461, dk: 143458, nl: 143452, es: 143454, it: 143450, jp: 143462, br: 143503, mx: 143468, pk: 143477 };

/** Search suggestions the App Store shows while typing, roughly by popularity. Unofficial but free. */
export function parseHints(xml) {
  return [...String(xml || '').matchAll(/<key>term<\/key>\s*<string>([^<]*)<\/string>/g)].map((m) =>
    m[1].replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').trim()
  ).filter(Boolean);
}

export async function suggestTerms(term, country = 'us') {
  const front = STOREFRONTS[country];
  if (!front) throw new Error(`Suggestions are not set up for ${country.toUpperCase()} yet`);
  const res = await fetchWithLimits(
    'app_search',
    `https://search.itunes.apple.com/WebObjects/MZSearchHints.woa/wa/hints?clientApplication=Software&term=${encodeURIComponent(term)}`,
    { headers: { 'User-Agent': 'AppStore/3.0 iOS/18.0', 'X-Apple-Store-Front': `${front}-1,29` } },
    { retries: 1, timeoutMs: 15000 }
  );
  if (!res.ok) throw new Error(`App Store suggestions answered ${res.status}`);
  return parseHints(await res.text());
}

const compactTop = (results) => results.filter((r) => !r.ad).slice(0, 12).map(({ id, name, subtitle, rating, rating_count }) => ({ id, name, subtitle, rating, rating_count }));

async function storeWebRank(db, keywordId, country, date, rank, results) {
  await db
    .prepare(
      `INSERT INTO aso_ranks (keyword_id, country, date, web_rank, web_checked_at, top) VALUES (?, ?, ?, ?, datetime('now'), ?)
       ON CONFLICT(keyword_id, country, date) DO UPDATE SET web_rank = excluded.web_rank, web_checked_at = excluded.web_checked_at, top = excluded.top`
    )
    .run(keywordId, country, date, rank, JSON.stringify(compactTop(results)));
}

export async function storeDeepRank(db, keywordId, country, date, rank, total) {
  await db
    .prepare(
      `INSERT INTO aso_ranks (keyword_id, country, date, api_rank, api_total, api_checked_at) VALUES (?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(keyword_id, country, date) DO UPDATE SET api_rank = excluded.api_rank, api_total = excluded.api_total, api_checked_at = excluded.api_checked_at`
    )
    .run(keywordId, country, date, rank, total);
}

// ───── listing (App Store Connect) ─────

const stateOf = (r) => r?.attributes?.appStoreState || r?.attributes?.appVersionState || r?.attributes?.state || null;

/** The live record if there is one, otherwise the newest (an app not yet released has only a draft). */
export function pickLive(records) {
  return records.find((r) => LIVE.has(stateOf(r))) || records[0] || null;
}

function related(parent, rel, included) {
  const ids = new Set((parent?.relationships?.[rel]?.data || []).map((d) => d.id));
  return included.filter((i) => ids.has(i.id));
}

/** Title and subtitle (app info) joined with keywords and promotional text (version) per locale. */
export function mergeListing(infoBody, versionBody) {
  const info = pickLive(infoBody?.data || []);
  const version = pickLive(versionBody?.data || []);
  const byLocale = new Map();
  const row = (locale) => {
    if (!byLocale.has(locale)) byLocale.set(locale, { locale, name: null, subtitle: null, keywords: null, promotional_text: null, version: null, state: null });
    return byLocale.get(locale);
  };
  for (const l of related(info, 'appInfoLocalizations', infoBody?.included || [])) {
    const r = row(l.attributes?.locale);
    r.name = l.attributes?.name ?? null;
    r.subtitle = l.attributes?.subtitle ?? null;
  }
  for (const l of related(version, 'appStoreVersionLocalizations', versionBody?.included || [])) {
    const r = row(l.attributes?.locale);
    r.keywords = l.attributes?.keywords ?? null;
    r.promotional_text = l.attributes?.promotionalText ?? null;
  }
  for (const r of byLocale.values()) {
    r.version = version?.attributes?.versionString || null;
    r.state = stateOf(version) || stateOf(info);
  }
  return [...byLocale.values()].filter((r) => r.locale);
}

export async function fetchListing(token, appId, platform = 'iphone') {
  const id = encodeURIComponent(appId);
  const infos = await ascGet(token, `/v1/apps/${id}/appInfos?limit=5&include=appInfoLocalizations&limit[appInfoLocalizations]=50`);
  const versions = await ascGet(
    token,
    `/v1/apps/${id}/appStoreVersions?limit=5&filter[platform]=${platform === 'mac' ? 'MAC_OS' : 'IOS'}&include=appStoreVersionLocalizations&limit[appStoreVersionLocalizations]=50`
  );
  return mergeListing(infos, versions);
}

export async function refreshListing(db, site, target) {
  const creds = await getAppStoreCredentials();
  if (!creds) throw new Error('Connect App Store Connect in Integrations to read the title, subtitle and keyword field.');
  try {
    const rows = await fetchListing(await appStoreToken(creds), target.app_id, target.platform);
    await db.prepare('DELETE FROM aso_listing WHERE site_id = ?').run(site.id);
    for (const r of rows) {
      await db
        .prepare(
          `INSERT INTO aso_listing (site_id, locale, name, subtitle, keywords, promotional_text, version, state, fetched_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
        )
        .run(site.id, r.locale, r.name, r.subtitle, r.keywords, r.promotional_text, r.version, r.state);
    }
    await db.prepare("UPDATE aso_settings SET listing_at = datetime('now'), listing_error = NULL WHERE site_id = ?").run(site.id);
    return rows.length;
  } catch (err) {
    await db.prepare("UPDATE aso_settings SET listing_at = datetime('now'), listing_error = ? WHERE site_id = ?").run(String(err.message).slice(0, 300), site.id);
    throw err;
  }
}

// ───── analysis ─────

export function words(text) {
  return (String(text || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter(Boolean);
}

const significant = (list) => list.filter((w) => !STOP.has(w));

/**
 * How a listing uses its space, and which tracked keywords it covers. The
 * App Store matches words across the title, subtitle and keyword field, so a
 * keyword is covered when each of its words appears in one of them.
 */
export function analyzeListing(listing, keywords = []) {
  if (!listing) return null;
  const name = listing.name || '';
  const subtitle = listing.subtitle || '';
  const field = listing.keywords || '';
  const nameWords = new Set(words(name));
  const subWords = new Set(words(subtitle));
  const fieldTerms = field.split(',').map((t) => t.trim()).filter(Boolean);
  const fieldWords = fieldTerms.flatMap((t) => words(t));
  const seen = new Map();
  for (const w of fieldWords) seen.set(w, (seen.get(w) || 0) + 1);

  const issues = [];
  const spaces = (field.match(/,\s+/g) || []).length;
  if (spaces) issues.push({ kind: 'spaces', text: `${spaces} space${spaces === 1 ? '' : 's'} after commas in the keyword field. Apple doesn't need them; that's ${spaces} wasted character${spaces === 1 ? '' : 's'}.` });
  const inTitle = [...new Set(fieldWords.filter((w) => nameWords.has(w) || subWords.has(w)))];
  if (inTitle.length) issues.push({ kind: 'repeat', words: inTitle, text: `Already in the title or subtitle, so wasted in the keyword field: ${inTitle.join(', ')}.` });
  const twice = [...seen.entries()].filter(([, n]) => n > 1).map(([w]) => w);
  if (twice.length) issues.push({ kind: 'twice', words: twice, text: `Repeated inside the keyword field: ${twice.join(', ')}. Once is enough.` });
  const stop = [...new Set(fieldWords.filter((w) => STOP.has(w)))];
  if (stop.length) issues.push({ kind: 'stop', words: stop, text: `Low-value words in the keyword field (Apple matches these anyway or they don't help): ${stop.join(', ')}.` });
  const free = LIMITS.keywords - field.length;
  if (field && free >= 10) issues.push({ kind: 'room', text: `${free} characters of the keyword field are unused.` });
  if (!field) issues.push({ kind: 'empty', text: 'The keyword field is empty (or the key cannot read it). It holds 100 characters of search terms nobody sees.' });
  if (name.length < LIMITS.name - 8) issues.push({ kind: 'name', text: `The title uses ${name.length} of 30 characters. A short descriptive phrase after the name (for example "Name: Passport Expiry") ranks for more searches.` });
  if (!subtitle) issues.push({ kind: 'subtitle', text: 'No subtitle. Its 30 characters are searchable and show under the name.' });

  const all = new Set([...nameWords, ...subWords, ...fieldWords]);
  const coverage = keywords.map((k) => {
    const ws = significant(words(k.keyword || k));
    const missing = ws.filter((w) => !all.has(w) && !all.has(w.replace(/s$/, '')) && !all.has(`${w}s`));
    return {
      keyword: k.keyword || k,
      covered: ws.length > 0 && missing.length === 0,
      missing,
      in_name: ws.some((w) => nameWords.has(w)),
    };
  });
  return {
    lengths: { name: name.length, subtitle: subtitle.length, keywords: field.length },
    limits: LIMITS,
    issues,
    coverage,
  };
}

/**
 * Words and two-word phrases the apps ranking for your keywords put in their
 * names and subtitles, counted by how many apps use them, that you don't
 * track and don't already use.
 */
export function keywordIdeas(tops, { tracked = [], ownText = '', ownIds = [], limit = 25 } = {}) {
  const trackedSet = new Set(tracked.map((t) => normalizeKeyword(t)).filter(Boolean));
  // A single word already inside a tracked phrase adds little; pairs stay.
  for (const t of [...trackedSet]) for (const w of t.split(' ')) trackedSet.add(w);
  const own = new Set(words(ownText));
  const skip = new Set(ownIds.map(String));
  const apps = new Map();
  for (const list of tops) for (const a of list || []) if (!skip.has(String(a.id))) apps.set(String(a.id), a);
  const counts = new Map();
  for (const a of apps.values()) {
    const terms = new Set();
    for (const part of [a.name, a.subtitle]) {
      const ws = words(part);
      ws.forEach((w, i) => {
        if (!STOP.has(w) && w.length > 2 && !/^\d+$/.test(w)) terms.add(w);
        const next = ws[i + 1];
        if (next && !STOP.has(w) && !STOP.has(next)) terms.add(`${w} ${next}`);
      });
    }
    for (const t of terms) {
      if (!counts.has(t)) counts.set(t, { term: t, apps: 0, examples: [] });
      const c = counts.get(t);
      c.apps += 1;
      if (c.examples.length < 3) c.examples.push(a.name);
    }
  }
  return [...counts.values()]
    .filter((c) => c.apps >= 2 && !trackedSet.has(c.term))
    .sort((a, b) => b.apps - a.apps || b.term.split(' ').length - a.term.split(' ').length || a.term.localeCompare(b.term))
    .slice(0, limit)
    .map((c) => ({ ...c, in_listing: c.term.split(' ').every((w) => own.has(w)) }));
}

// ───── settings and data ─────

export async function asoLinks(db, siteId) {
  return db.prepare('SELECT store, app_ref, app_name FROM app_links WHERE site_id = ?').all(siteId);
}

export async function getAsoSettings(db, site) {
  let row = await db.prepare('SELECT * FROM aso_settings WHERE site_id = ?').get(site.id);
  if (!row) {
    const top = await db
      .prepare('SELECT country, SUM(installs) AS n FROM app_daily_countries WHERE site_id = ? GROUP BY country ORDER BY n DESC LIMIT 5')
      .all(site.id);
    const countries = defaultCountries(top.map((t) => t.country));
    await db.prepare('INSERT OR IGNORE INTO aso_settings (site_id, countries) VALUES (?, ?)').run(site.id, countries.join(','));
    row = await db.prepare('SELECT * FROM aso_settings WHERE site_id = ?').get(site.id);
  }
  return { ...row, countries: parseCountries(row.countries || FILL_COUNTRIES.join(',')) };
}

export async function addKeywords(db, siteId, text) {
  const list = parseKeywords(text);
  const have = await db.prepare('SELECT COUNT(*) AS n FROM aso_keywords WHERE site_id = ?').get(siteId);
  let room = MAX_KEYWORDS - (have?.n || 0);
  let added = 0;
  for (const k of list) {
    if (room <= 0) break;
    const r = await db.prepare('INSERT OR IGNORE INTO aso_keywords (site_id, keyword) VALUES (?, ?)').run(siteId, k);
    if (r.changes) {
      added += 1;
      room -= 1;
    }
  }
  return { added, skipped: list.length - added };
}

/** Read web ranks for one product: due countries (or the given ones), keywords not read today. */
export async function checkRanks(db, site, target, { countries, date = todayIso(), deadline = Infinity } = {}) {
  const keywords = await db.prepare('SELECT id, keyword FROM aso_keywords WHERE site_id = ? AND active = 1 ORDER BY id').all(site.id);
  let checked = 0;
  const errors = [];
  for (const country of countries) {
    const done = new Set(
      (await db.prepare('SELECT keyword_id FROM aso_ranks WHERE country = ? AND date = ? AND web_checked_at IS NOT NULL AND keyword_id IN (SELECT id FROM aso_keywords WHERE site_id = ?)').all(country, date, site.id)).map((r) => r.keyword_id)
    );
    for (const k of keywords) {
      if (done.has(k.id)) continue;
      if (Date.now() > deadline) return { checked, errors, stopped: true };
      try {
        const results = await searchStore(k.keyword, country, target.platform);
        await storeWebRank(db, k.id, country, date, rankIn(results, target.app_id), results);
        checked += 1;
      } catch (err) {
        errors.push(`${k.keyword} (${country}): ${err.message}`);
        if (isRateLimitError(err)) return { checked, errors, stopped: true };
      }
    }
  }
  return { checked, errors, stopped: false };
}

/** The daily run: web ranks for every ASO product, and the listing once a week. */
export async function syncAso(db, { budgetMs = 8 * 60 * 1000, now = new Date(), siteIds = null } = {}) {
  const deadline = Date.now() + budgetMs;
  const date = todayIso(now);
  const sites = await db.prepare("SELECT id, user_id, name, domain, kind FROM sites WHERE kind IN ('ios_app', 'extension') ORDER BY id").all();
  const summary = { products: [], errors: [] };
  for (const site of sites) {
    if (siteIds && !siteIds.includes(site.id)) continue;
    if (Date.now() > deadline) break;
    const target = asoTarget(site, await asoLinks(db, site.id));
    if (!target) continue;
    const settings = await getAsoSettings(db, site);
    const r = await checkRanks(db, site, target, { countries: dueCountries(settings.countries, date), date, deadline });
    summary.products.push({ id: site.id, checked: r.checked });
    summary.errors.push(...r.errors.slice(0, 5).map((e) => `${site.name}: ${e}`));
    const stale = !settings.listing_at || Date.parse(String(settings.listing_at).replace(' ', 'T') + 'Z') < now.getTime() - LISTING_DAYS * 86400000;
    if (stale) {
      try {
        await refreshListing(db, site, target);
      } catch (err) {
        summary.errors.push(`${site.name} listing: ${err.message}`);
      }
    }
  }
  return summary;
}

const parseJson = (s, fallback) => {
  try {
    return JSON.parse(s);
  } catch {
    return fallback;
  }
};

/** Rank alerts for the Checkup: out of the top 12, or down 3 or more, against a week before. */
export function rankAlerts(keywords) {
  const out = [];
  for (const k of keywords) {
    for (const [country, r] of Object.entries(k.ranks || {})) {
      if (r.web_rank_prev == null || !r.date) continue;
      if (r.web_rank == null) out.push({ keyword: k.keyword, country, text: `"${k.keyword}" (${country.toUpperCase()}) fell out of the top 12 (was #${r.web_rank_prev}).` });
      else if (r.web_rank - r.web_rank_prev >= 3) out.push({ keyword: k.keyword, country, text: `"${k.keyword}" (${country.toUpperCase()}) fell from #${r.web_rank_prev} to #${r.web_rank}.` });
    }
  }
  return out;
}

export async function asoReport(db, site) {
  const links = await asoLinks(db, site.id);
  const target = asoTarget(site, links);
  if (!target) return { site: { id: site.id, name: site.name, kind: site.kind }, target: null };
  const settings = await getAsoSettings(db, site);
  const keywords = await db.prepare('SELECT id, keyword, active, created_at FROM aso_keywords WHERE site_id = ? ORDER BY id').all(site.id);
  const since = addDays(todayIso(), -45);
  const rows = keywords.length
    ? await db
        .prepare(
          `SELECT r.* FROM aso_ranks r JOIN aso_keywords k ON k.id = r.keyword_id
           WHERE k.site_id = ? AND r.date >= ? ORDER BY r.date ASC`
        )
        .all(site.id, since)
    : [];

  const byKey = new Map();
  for (const r of rows) {
    const key = `${r.keyword_id}|${r.country}`;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(r);
  }
  const tops = [];
  const out = keywords.map((k) => {
    const ranks = {};
    for (const c of settings.countries) {
      const list = byKey.get(`${k.id}|${c}`) || [];
      const web = list.filter((r) => r.web_checked_at);
      const latest = web[web.length - 1] || null;
      const weekAgo = latest ? [...web].reverse().find((r) => r.date <= addDays(latest.date, -6)) || null : null;
      const deep = [...list].reverse().find((r) => r.api_checked_at) || null;
      const top = latest ? parseJson(latest.top, []) : [];
      if (top.length) tops.push(top);
      ranks[c] = {
        date: latest?.date || null,
        web_rank: latest ? latest.web_rank : null,
        web_rank_prev: weekAgo ? weekAgo.web_rank : null,
        top,
        api_rank: deep ? deep.api_rank : null,
        api_total: deep ? deep.api_total : null,
        api_date: deep?.date || null,
        history: web.map((r) => ({ date: r.date, rank: r.web_rank })),
      };
    }
    return { ...k, ranks };
  });

  const listing = await db.prepare('SELECT * FROM aso_listing WHERE site_id = ? ORDER BY locale').all(site.id);
  const primary = listing.find((l) => l.locale === 'en-US') || listing.find((l) => /^en/.test(l.locale)) || listing[0] || null;
  const active = out.filter((k) => k.active);
  const first = settings.countries[0];
  const inTop = active.filter((k) => k.ranks[first]?.web_rank != null).length;
  const creds = await getAppStoreCredentials();
  return {
    site: { id: site.id, name: site.name, kind: site.kind },
    target: {
      ...target,
      store_url: `https://apps.apple.com/${first}/app/id${target.app_id}`,
    },
    countries: settings.countries,
    max_keywords: MAX_KEYWORDS,
    keywords: out,
    summary: {
      tracked: active.length,
      in_top12: inTop,
      country: first,
      checked: active.some((k) => k.ranks[first]?.date),
    },
    listing,
    primary_locale: primary?.locale || null,
    analysis: analyzeListing(primary, active),
    ideas: keywordIdeas(tops, {
      tracked: keywords.map((k) => k.keyword),
      ownText: [primary?.name, primary?.subtitle, primary?.keywords].filter(Boolean).join(' '),
      ownIds: [target.app_id],
    }),
    alerts: rankAlerts(active),
    listing_at: settings.listing_at,
    listing_error: settings.listing_error,
    app_store_connected: !!creds,
  };
}
