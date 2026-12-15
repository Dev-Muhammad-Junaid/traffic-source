/**
 * The daily Growth run: Google's ranking updates, then for every product the
 * checks that are due. Site checks, query-to-page pairs, backlinks and
 * listings refresh weekly; index inspection takes a batch a day; AI prompts
 * rerun once a week per engine. Each step records its own errors, so one
 * failing source never stops the rest.
 */
import { getDb } from './db';
import { fetchWithLimits, isRateLimitError } from './rate-limit';
import { getUserConnection, getDecryptedRefreshToken, refreshAccessToken, querySearchAnalytics } from './gsc';
import { TOTALS_RETENTION_DAYS } from './gsc-sync';
import { classifyUpdate, defaultBrandTerms, parseTerms, parseCompetitors } from './growth-search';
import { runSiteChecks, siteOrigin } from './growth-checks';
import { refreshIndexUrls, inspectBatch } from './growth-index';
import { fetchBingBacklinks, storeBacklinks, fetchAhrefsDr, fetchOpenPageRank, checkListing, domainOf } from './growth-links';
import { autoLinkProducts } from './auto-link';
import { getGrowthKeys, connectedEngines, askEngine, analyzeAnswer, identifiersFor, ENGINES, RERUN_DAYS } from './ai-visibility';

export const WEEKLY_HOURS = 6 * 24;
const today = () => new Date().toISOString().slice(0, 10);

function dayBefore(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function isoDaysAgo(n) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

// ───── Google ranking updates ─────

export function parseIncidents(list) {
  return (Array.isArray(list) ? list : [])
    .filter((i) => i?.id && i.begin && /ranking/i.test(i.service_name || ''))
    .map((i) => ({
      id: i.id,
      title: String(i.external_desc || 'Google update').trim(),
      kind: classifyUpdate(i.external_desc, i.service_name),
      begins_at: i.begin,
      ends_at: i.end || null,
      url: i.uri ? `https://status.search.google.com/${String(i.uri).replace(/^\//, '')}` : 'https://status.search.google.com/products/rGHU1u87FJnkP6W2GwMi/history',
    }));
}

export async function syncSearchUpdates(db) {
  const res = await fetchWithLimits('google_status', 'https://status.search.google.com/incidents.json', {}, { retries: 1, timeoutMs: 15000 });
  if (!res.ok) throw new Error(`Google Search Status answered ${res.status}`);
  const updates = parseIncidents(await res.json());
  if (updates.length) {
    await db.batch(
      updates.map((u) => ({
        sql: `INSERT INTO search_updates (id, title, kind, begins_at, ends_at, url, updated_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
              ON CONFLICT(id) DO UPDATE SET title = excluded.title, kind = excluded.kind, begins_at = excluded.begins_at,
                ends_at = excluded.ends_at, url = excluded.url, updated_at = excluded.updated_at`,
        params: [u.id, u.title, u.kind, u.begins_at, u.ends_at, u.url],
      }))
    );
  }
  return updates.length;
}

// ───── settings ─────

export async function getGrowthSettings(db, site) {
  let row = await db.prepare('SELECT * FROM growth_settings WHERE site_id = ?').get(site.id);
  if (!row) {
    const terms = defaultBrandTerms(site).join(', ');
    await db.prepare('INSERT OR IGNORE INTO growth_settings (site_id, brand_terms) VALUES (?, ?)').run(site.id, terms);
    row = await db.prepare('SELECT * FROM growth_settings WHERE site_id = ?').get(site.id);
  }
  return {
    ...row,
    brandTerms: parseTerms(row.brand_terms),
    competitorList: parseCompetitors(row.competitors),
  };
}

function due(at, hours) {
  if (!at) return true;
  const t = Date.parse(at.includes('T') ? at : `${at.replace(' ', 'T')}Z`);
  return !Number.isFinite(t) || Date.now() - t > hours * 3600 * 1000;
}

async function setStamp(db, siteId, column, error = null) {
  await db.prepare(`UPDATE growth_settings SET ${column} = datetime('now'), last_error = ? WHERE site_id = ?`).run(error, siteId);
}

async function gscToken(db, site) {
  const link = await db.prepare("SELECT gsc_property FROM gsc_site_links WHERE site_id = ? AND status != 'disabled'").get(site.id);
  if (!link) return null;
  const conn = await getUserConnection(site.user_id);
  if (!conn) return null;
  return { property: link.gsc_property, accessToken: await refreshAccessToken(getDecryptedRefreshToken(conn)) };
}

// ───── steps ─────

export async function runChecksStep(db, site, keys, { withSpeed = true } = {}) {
  const { check, sitemapUrls } = await runSiteChecks(site.domain, { pageSpeedKey: keys.growth_pagespeed_key, withSpeed: withSpeed && !!keys.growth_pagespeed_key });
  if (!keys.growth_pagespeed_key) check.speed = { skipped: 'no_key' };
  await db
    .prepare(`INSERT INTO site_checks (site_id, date, data) VALUES (?, ?, ?) ON CONFLICT(site_id, date) DO UPDATE SET data = excluded.data`)
    .run(site.id, today(), JSON.stringify(check));
  await db.prepare(`DELETE FROM site_checks WHERE site_id = ? AND date < date('now', '-120 days')`).run(site.id);
  return { check, sitemapUrls };
}

/** Query and page together for the last 28 days: what cannibalization and page opportunities need. */
export async function runPairsStep(db, site, gsc) {
  const endDate = isoDaysAgo(2);
  const startDate = isoDaysAgo(29);
  const rows = await querySearchAnalytics({ ...gsc, startDate, endDate, dimensions: ['query', 'page'], rowLimit: 10000 });
  const statements = [{ sql: 'DELETE FROM gsc_query_pages WHERE site_id = ?', params: [site.id] }];
  for (const r of rows) {
    const [query, page] = r.keys || [];
    if (!query || !page) continue;
    statements.push({
      sql: `INSERT OR REPLACE INTO gsc_query_pages (site_id, query, page, clicks, impressions, position, start_date, end_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [site.id, query, page, r.clicks || 0, r.impressions || 0, r.position || 0, startDate, endDate],
    });
  }
  await db.batch(statements);
  return rows.length;
}

/** Search Console keeps 16 months; daily totals are small, so fill them once for the update history. */
export async function backfillTotals(db, site, gsc) {
  const row = await db.prepare('SELECT MIN(date) AS first FROM gsc_daily_totals WHERE site_id = ?').get(site.id);
  const oldest = isoDaysAgo(TOTALS_RETENTION_DAYS - 5);
  if (row?.first && row.first <= isoDaysAgo(400)) return 0;
  const endDate = row?.first ? dayBefore(row.first) : isoDaysAgo(3);
  if (endDate <= oldest) return 0;
  const rows = await querySearchAnalytics({ ...gsc, startDate: oldest, endDate, dimensions: ['date'], rowLimit: 1000 });
  const statements = rows
    .filter((r) => r.keys?.[0])
    .map((r) => ({
      sql: `INSERT INTO gsc_daily_totals (site_id, date, clicks, impressions, ctr, position) VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(site_id, date) DO NOTHING`,
      params: [site.id, r.keys[0], r.clicks || 0, r.impressions || 0, r.ctr || 0, r.position || 0],
    }));
  if (statements.length) await db.batch(statements);
  return statements.length;
}

export async function runIndexStep(db, site, gsc, { sitemapUrls = null, limit = 40, deadline = Infinity } = {}) {
  if (sitemapUrls) {
    const pages = await db
      .prepare(`SELECT DISTINCT page FROM gsc_daily_pages WHERE site_id = ? AND date >= date('now', '-30 days') AND impressions > 0 LIMIT 500`)
      .all(site.id);
    await refreshIndexUrls(db, site.id, sitemapUrls, pages.map((p) => p.page));
  }
  return inspectBatch(db, { siteId: site.id, accessToken: gsc.accessToken, property: gsc.property, limit, deadline });
}

export async function runLinksStep(db, site, keys, { deadline = Infinity } = {}) {
  const host = domainOf(siteOrigin(site.domain));
  const notes = [];
  const bing = await db.prepare('SELECT bing_url FROM bing_site_links WHERE site_id = ?').get(site.id);
  if (bing) {
    try {
      const { links } = await fetchBingBacklinks(bing.bing_url, { deadline });
      await storeBacklinks(db, site.id, host, links);
    } catch (err) {
      notes.push(`Bing links: ${err.message}`);
    }
  }
  let pageRank = null;
  let oprDomains = null;
  if (keys.growth_openpagerank_key) {
    try {
      const r = (await fetchOpenPageRank([host], keys.growth_openpagerank_key))[host];
      pageRank = r?.page_rank ?? null;
      oprDomains = r?.referring_domains ?? null;
    } catch (err) {
      notes.push(`Open PageRank: ${err.message}`);
    }
  }
  let dr = null;
  if (keys.growth_ahrefs_key) {
    try {
      dr = await fetchAhrefsDr(host, keys.growth_ahrefs_key);
    } catch (err) {
      notes.push(`Ahrefs: ${err.message}`);
    }
  }
  const stats = await db
    .prepare(
      `SELECT COUNT(*) AS backlinks, COUNT(DISTINCT source_domain) AS domains, COUNT(DISTINCT target_url) AS pages
       FROM backlinks WHERE site_id = ? AND last_seen_at >= datetime('now', '-45 days')`
    )
    .get(site.id);
  await db
    .prepare(
      `INSERT INTO authority_daily (site_id, date, referring_domains, backlinks, linked_pages, page_rank, opr_referring_domains, domain_rating)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(site_id, date) DO UPDATE SET referring_domains = excluded.referring_domains, backlinks = excluded.backlinks,
         linked_pages = excluded.linked_pages, page_rank = excluded.page_rank, opr_referring_domains = excluded.opr_referring_domains,
         domain_rating = excluded.domain_rating`
    )
    .run(site.id, today(), bing ? stats.domains : null, bing ? stats.backlinks : null, bing ? stats.pages : null, pageRank, oprDomains, dr);
  return { notes };
}

async function storeRefs(db, siteId) {
  const rows = await db.prepare('SELECT app_ref FROM app_links WHERE site_id = ?').all(siteId);
  return rows.map((r) => r.app_ref);
}

export async function runListingsStep(db, site, { force = false, deadline = Infinity } = {}) {
  const host = domainOf(siteOrigin(site.domain));
  const targets = [host, ...(await storeRefs(db, site.id))].filter((t) => t && t !== 'cal.com');
  if (site.kind === 'cal_link') targets.push(String(site.domain).toLowerCase());
  const rows = await db
    .prepare(`SELECT id, url FROM listings WHERE site_id = ? AND url IS NOT NULL AND url != '' ${force ? '' : "AND (checked_at IS NULL OR checked_at < datetime('now', '-6 days'))"}`)
    .all(site.id);
  let checked = 0;
  for (const l of rows) {
    if (Date.now() > deadline) break;
    let r;
    try {
      r = await checkListing(l.url, targets);
    } catch (err) {
      if (isRateLimitError(err)) throw err;
      r = { check_status: 'error', has_link: null, nofollow: null };
    }
    await db
      .prepare(`UPDATE listings SET check_status = ?, has_link = ?, nofollow = ?, checked_at = datetime('now'),
                  status = CASE WHEN ? = 'live' THEN 'live' ELSE status END WHERE id = ?`)
      .run(r.check_status, r.has_link, r.nofollow, r.check_status, l.id);
    checked += 1;
  }
  return checked;
}

/** Ask one prompt on the given engines in parallel and store each answer. */
export async function runPrompt(db, site, prompt, engines, keys, settings) {
  const identifiers = identifiersFor(site, await storeRefs(db, site.id));
  const date = today();
  const results = await Promise.all(
    engines.map(async (engine) => {
      try {
        const answer = await askEngine(engine, prompt.prompt, keys);
        return { engine, ...analyzeAnswer(answer, { brandTerms: settings.brandTerms, identifiers, competitors: settings.competitorList }), answer: answer.text.slice(0, 6000), error: null };
      } catch (err) {
        return { engine, error: String(err.message || err).slice(0, 300) };
      }
    })
  );
  for (const r of results) {
    await db
      .prepare(
        `INSERT INTO ai_answers (site_id, prompt_id, engine, date, mentioned, cited, rank, competitors, citations, answer, error)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(prompt_id, engine, date) DO UPDATE SET mentioned = excluded.mentioned, cited = excluded.cited, rank = excluded.rank,
           competitors = excluded.competitors, citations = excluded.citations, answer = excluded.answer, error = excluded.error`
      )
      .run(site.id, prompt.id, r.engine, date, r.mentioned ? 1 : 0, r.cited ? 1 : 0, r.rank ?? null,
        JSON.stringify(r.competitors || []), JSON.stringify(r.citations || []), r.answer || null, r.error);
  }
  return results;
}

/** Prompts with at least one engine whose last answer is older than a week. */
export async function duePrompts(db, siteId, engines) {
  const prompts = await db.prepare('SELECT id, prompt FROM ai_prompts WHERE site_id = ? AND active = 1 ORDER BY id').all(siteId);
  const last = await db
    .prepare(`SELECT prompt_id, engine, MAX(date) AS date FROM ai_answers WHERE site_id = ? AND error IS NULL GROUP BY prompt_id, engine`)
    .all(siteId);
  const seen = new Map(last.map((r) => [`${r.prompt_id}:${r.engine}`, r.date]));
  const cutoff = isoDaysAgo(RERUN_DAYS - 1);
  return prompts
    .map((p) => ({ ...p, engines: engines.filter((e) => !(seen.get(`${p.id}:${e}`) >= cutoff)) }))
    .filter((p) => p.engines.length);
}

// ───── the daily run ─────

export async function syncGrowth({ budgetMs = 12 * 60 * 1000, userId = null, maxAiCalls = 40 } = {}) {
  const db = await getDb();
  const deadline = Date.now() + budgetMs;
  const summary = { updates: null, sites: [], errors: [] };

  try {
    summary.updates = await syncSearchUpdates(db);
  } catch (err) {
    summary.errors.push(`Google updates: ${err.message}`);
  }

  // Pick up properties created since a product was added (a new Search
  // Console domain, a Bing import, a Chrome Web Store property).
  const users = await db.prepare(`SELECT DISTINCT user_id FROM sites ${userId ? 'WHERE user_id = ?' : ''}`).all(...(userId ? [userId] : []));
  for (const u of users) {
    try {
      const r = await autoLinkProducts(db, u.user_id);
      summary.auto_linked = (summary.auto_linked || []).concat(r.linked);
    } catch (err) {
      summary.errors.push(`Auto-link: ${err.message}`);
    }
  }

  const keys = await getGrowthKeys();
  const engines = connectedEngines(keys);
  let aiCalls = 0;
  const sites = await db
    .prepare(`SELECT id, user_id, name, domain, kind FROM sites ${userId ? 'WHERE user_id = ?' : ''} ORDER BY id`)
    .all(...(userId ? [userId] : []));

  for (const site of sites) {
    if (Date.now() > deadline) break;
    const result = { id: site.id, steps: [] };
    const fail = (step, err) => {
      const msg = `${step}: ${String(err?.message || err).slice(0, 200)}`;
      result.steps.push(msg);
      summary.errors.push(`${site.name} ${msg}`);
    };
    const settings = await getGrowthSettings(db, site);
    const isWeb = (site.kind || 'website') === 'website';

    if (isWeb) {
      let sitemapUrls = null;
      if (due(settings.checks_at, WEEKLY_HOURS)) {
        try {
          sitemapUrls = (await runChecksStep(db, site, keys)).sitemapUrls;
          await setStamp(db, site.id, 'checks_at');
          result.steps.push('checks');
        } catch (err) {
          fail('checks', err);
        }
      }
      let gsc = null;
      try {
        gsc = await gscToken(db, site);
      } catch (err) {
        fail('search console', err);
      }
      if (gsc) {
        if (due(settings.pairs_at, WEEKLY_HOURS)) {
          try {
            await runPairsStep(db, site, gsc);
            await backfillTotals(db, site, gsc);
            await setStamp(db, site.id, 'pairs_at');
            result.steps.push('pairs');
          } catch (err) {
            fail('query pages', err);
          }
        }
        try {
          const r = await runIndexStep(db, site, gsc, { sitemapUrls, deadline });
          result.steps.push(`index ${r.inspected}`);
        } catch (err) {
          fail('index', err);
        }
      }
      if (due(settings.links_at, WEEKLY_HOURS)) {
        try {
          const r = await runLinksStep(db, site, keys, { deadline });
          await setStamp(db, site.id, 'links_at', r.notes.join('; ') || null);
          result.steps.push('links');
        } catch (err) {
          fail('links', err);
        }
      }
    }

    try {
      await runListingsStep(db, site, { deadline });
    } catch (err) {
      fail('listings', err);
    }

    if (engines.length && aiCalls < maxAiCalls) {
      for (const p of await duePrompts(db, site.id, engines)) {
        if (Date.now() > deadline - 120000 || aiCalls >= maxAiCalls) break;
        await runPrompt(db, site, p, p.engines, keys, settings);
        aiCalls += p.engines.length;
      }
    }
    summary.sites.push(result);
  }
  summary.ai_calls = aiCalls;
  summary.engines = engines.map((e) => ENGINES[e].label);
  return summary;
}

