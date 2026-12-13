/**
 * Index coverage from the Search Console URL Inspection API: for each URL in
 * the sitemap (and pages that get search impressions), whether Google has it
 * indexed, why not, and when Googlebot last crawled it.
 *
 * The API allows 2,000 inspections a day per property, so a run inspects a
 * batch, oldest first, and a site's whole sitemap is covered over a few days.
 */
import { fetchWithLimits } from './rate-limit';

const INSPECT_URL = 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect';

/** Re-inspect indexed pages every two weeks and problem pages every 3 days. */
export const RECHECK_INDEXED_DAYS = 14;
export const RECHECK_PROBLEM_DAYS = 3;

export function parseInspection(json) {
  const r = json?.inspectionResult?.indexStatusResult || {};
  return {
    verdict: r.verdict || null,
    coverage_state: r.coverageState || null,
    indexing_state: r.indexingState || null,
    robots_state: r.robotsTxtState || null,
    fetch_state: r.pageFetchState || null,
    google_canonical: r.googleCanonical || null,
    user_canonical: r.userCanonical || null,
    last_crawl_at: r.lastCrawlTime || null,
  };
}

/** Indexed, or the reason it is not, in a few plain groups. */
export function indexGroup(row) {
  if (row.error) return 'error';
  if (!row.inspected_at) return 'pending';
  if (row.verdict === 'PASS') return 'indexed';
  const s = String(row.coverage_state || '').toLowerCase();
  if (s.includes('crawled - currently not indexed')) return 'crawled_not_indexed';
  if (s.includes('discovered')) return 'discovered_not_indexed';
  if (s.includes('unknown to google') || s.includes('not found')) return 'unknown';
  if (s.includes('duplicate') || s.includes('alternate') || s.includes('canonical')) return 'duplicate';
  if (s.includes('noindex') || s.includes('robots') || s.includes('blocked')) return 'excluded';
  if (s.includes('404') || s.includes('soft') || s.includes('redirect') || s.includes('server error')) return 'error';
  return 'not_indexed';
}

export const INDEX_GROUPS = {
  indexed: { label: 'Indexed', fix: null },
  crawled_not_indexed: { label: 'Crawled, not indexed', fix: 'Google read the page and chose not to index it. Make it more useful and distinct, and link to it from indexed pages.' },
  discovered_not_indexed: { label: 'Discovered, not crawled', fix: 'Google knows the URL but has not crawled it. Add internal links from strong pages and keep it in the sitemap.' },
  unknown: { label: 'Unknown to Google', fix: 'Google has not seen it. Link to it internally, keep it in the sitemap, and request indexing in Search Console.' },
  duplicate: { label: 'Duplicate or canonical elsewhere', fix: 'Google picked another URL as canonical. Check the canonical tag, or merge the pages.' },
  excluded: { label: 'Excluded (noindex or robots)', fix: 'A noindex tag or robots.txt keeps it out. Remove it if the page should rank.' },
  error: { label: 'Error (404, redirect, server)', fix: 'Fix the page or drop the URL from the sitemap.' },
  not_indexed: { label: 'Not indexed', fix: 'See the reason in Search Console.' },
  pending: { label: 'Not inspected yet', fix: null },
};

export async function inspectUrl({ accessToken, property, url }) {
  const res = await fetchWithLimits(
    'gsc_inspect',
    INSPECT_URL,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ inspectionUrl: url, siteUrl: property, languageCode: 'en-US' }),
    },
    { retries: 1, timeoutMs: 20000, budgetMs: 25000 }
  );
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message || `URL Inspection answered ${res.status}`);
  return parseInspection(body);
}

/**
 * Keep the URL list in step with the sitemap and with pages that got search
 * impressions. Pages that left the sitemap and get no impressions are dropped.
 */
export async function refreshIndexUrls(db, siteId, sitemapUrls, impressionPages) {
  const inSitemap = new Set(sitemapUrls);
  const all = new Set([...sitemapUrls, ...impressionPages]);
  const existing = await db.prepare('SELECT url FROM index_status WHERE site_id = ?').all(siteId);
  const statements = [];
  for (const url of all) {
    statements.push({
      sql: `INSERT INTO index_status (site_id, url, in_sitemap) VALUES (?, ?, ?)
            ON CONFLICT(site_id, url) DO UPDATE SET in_sitemap = excluded.in_sitemap`,
      params: [siteId, url, inSitemap.has(url) ? 1 : 0],
    });
  }
  for (const { url } of existing) {
    if (!all.has(url)) statements.push({ sql: 'DELETE FROM index_status WHERE site_id = ? AND url = ?', params: [siteId, url] });
  }
  if (statements.length) await db.batch(statements);
  return all.size;
}

/** The URLs due for inspection, never-inspected first. */
export async function dueUrls(db, siteId, limit) {
  return db
    .prepare(
      `SELECT url FROM index_status WHERE site_id = ? AND (
         inspected_at IS NULL
         OR (verdict = 'PASS' AND inspected_at < datetime('now', '-${RECHECK_INDEXED_DAYS} days'))
         OR ((verdict IS NULL OR verdict != 'PASS') AND inspected_at < datetime('now', '-${RECHECK_PROBLEM_DAYS} days'))
       )
       ORDER BY inspected_at IS NOT NULL, inspected_at ASC, in_sitemap DESC LIMIT ?`
    )
    .all(siteId, limit);
}

export async function inspectBatch(db, { siteId, accessToken, property, limit = 40, deadline = Infinity }) {
  const due = await dueUrls(db, siteId, limit);
  let done = 0;
  for (const { url } of due) {
    if (Date.now() > deadline) break;
    let row;
    try {
      row = { ...(await inspectUrl({ accessToken, property, url })), error: null };
    } catch (err) {
      if (err?.code === 'rate_limited') throw err;
      row = { error: String(err.message || err).slice(0, 300) };
    }
    await db
      .prepare(
        `UPDATE index_status SET verdict = ?, coverage_state = ?, indexing_state = ?, robots_state = ?, fetch_state = ?,
           google_canonical = ?, user_canonical = ?, last_crawl_at = ?, error = ?, inspected_at = datetime('now')
         WHERE site_id = ? AND url = ?`
      )
      .run(row.verdict ?? null, row.coverage_state ?? null, row.indexing_state ?? null, row.robots_state ?? null, row.fetch_state ?? null,
        row.google_canonical ?? null, row.user_canonical ?? null, row.last_crawl_at ?? null, row.error, siteId, url);
    done += 1;
  }
  return { inspected: done, due: due.length };
}
