/**
 * Compact, read-only data for the /api/agent endpoints. Every function takes
 * a db client and returns plain JSON-ready objects with short keys, rounded
 * numbers and capped lists, so an agent can read a week of data in one call.
 */
import { buildSessionFilters } from './session-filters';
import { channelSql, aiAssistantSql, classifyAiAssistant } from './channels';

export const MAX_DAYS = 90;
export const MAX_LIMIT = 50;

// ───── small helpers ─────

export function clampInt(value, { min, max, fallback }) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function round(value, digits = 2) {
  const n = Number(value) || 0;
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

export function pctChange(current, previous) {
  const c = Number(current) || 0;
  const p = Number(previous) || 0;
  if (p === 0) return c > 0 ? null : 0; // null = "new", no baseline
  return round(((c - p) / p) * 100, 1);
}

function isoDay(date) {
  return date.toISOString().slice(0, 10);
}

function addDays(isoDate, n) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return isoDay(d);
}

/**
 * The current window is the last `days` days including today (UTC); the
 * previous window is the `days` days before it. `endExclusive` bounds let
 * plain string comparison on 'YYYY-MM-DD HH:MM:SS' columns use the indexes.
 */
export function trafficWindows(days, now = new Date()) {
  const to = isoDay(now);
  const from = addDays(to, -(days - 1));
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(days - 1));
  return {
    current: { from, to, endExclusive: addDays(to, 1) },
    previous: { from: prevFrom, to: prevTo, endExclusive: from },
  };
}

/**
 * Search Console data lags 2–3 days, so its window ends at today-2 (inclusive),
 * matching the dashboard's GSC page.
 */
export function searchWindows(days, now = new Date(), lagDays = 2) {
  const to = addDays(isoDay(now), -lagDays);
  const from = addDays(to, -(days - 1));
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(days - 1));
  return { current: { from, to }, previous: { from: prevFrom, to: prevTo } };
}

/** Filters an agent may pass, mapped to the dashboard's session filters. */
export const AGENT_FILTER_KEYS = ['channel_group', 'ai_assistant', 'channel', 'country', 'city', 'device', 'browser', 'os', 'entry_page'];

/**
 * WHERE fragment (starting with " AND ") plus its bound params, built with the
 * same code the dashboard uses, so agent numbers match what you see on screen.
 */
export function buildFilter(excludeInternal, filters = {}, alias = '') {
  const query = { exclude_internal: excludeInternal ? '1' : '0' };
  for (const key of AGENT_FILTER_KEYS) {
    if (filters[key] != null && filters[key] !== '') query[key] = String(filters[key]);
  }
  const { clauses, params } = buildSessionFilters(query, alias, { siteId: null });
  return { sql: clauses.length ? ' AND ' + clauses.join(' AND ') : '', params };
}

// ───── traffic (first-party tracker) ─────

async function sessionTotals(db, siteId, win, f) {
  const row = await db
    .prepare(
      `SELECT COUNT(DISTINCT visitor_id) AS visitors,
              COUNT(*) AS sessions,
              COALESCE(SUM(page_count), 0) AS pageviews,
              COALESCE(SUM(is_bounce), 0) AS bounces,
              COALESCE(AVG(duration), 0) AS avg_duration
       FROM sessions
       WHERE site_id = ? AND started_at >= ? AND started_at < ?${f.sql}`
    )
    .get(siteId, win.from, win.endExclusive, ...f.params);
  const sessions = row?.sessions || 0;
  return {
    visitors: row?.visitors || 0,
    sessions,
    pageviews: row?.pageviews || 0,
    bounce_rate: sessions ? round((row.bounces / sessions) * 100, 1) : 0,
    avg_duration_s: Math.round(row?.avg_duration || 0),
  };
}

export async function trafficSummary(db, siteId, { days = 7, limit = 10, excludeInternal = false, now, filters = {} } = {}) {
  const { current, previous } = trafficWindows(days, now);
  const f = buildFilter(excludeInternal, filters, '');
  const fS = buildFilter(excludeInternal, filters, 's');
  const sessWhere = `site_id = ? AND started_at >= ? AND started_at < ?${f.sql}`;
  const sessParams = [siteId, current.from, current.endExclusive, ...f.params];

  const totals = await sessionTotals(db, siteId, current, f);
  const prev = await sessionTotals(db, siteId, previous, f);

  const daily = await db
    .prepare(
      `SELECT date(started_at) AS date, COUNT(DISTINCT visitor_id) AS visitors,
              COUNT(*) AS sessions, COALESCE(SUM(page_count), 0) AS pageviews
       FROM sessions WHERE ${sessWhere}
       GROUP BY date(started_at) ORDER BY date ASC`
    )
    .all(...sessParams);

  const topPages = await db
    .prepare(
      `SELECT pv.pathname AS path, COUNT(*) AS views, COUNT(DISTINCT pv.visitor_id) AS visitors
       FROM page_views pv
       INNER JOIN sessions s ON s.id = pv.session_id
       WHERE pv.site_id = ? AND pv.timestamp >= ? AND pv.timestamp < ?${fS.sql}
       GROUP BY pv.pathname ORDER BY views DESC LIMIT ?`
    )
    .all(siteId, current.from, current.endExclusive, ...fS.params, limit);

  const entryPages = await db
    .prepare(
      `SELECT entry_page AS path, COUNT(*) AS sessions, ROUND(AVG(is_bounce) * 100, 1) AS bounce_rate
       FROM sessions WHERE ${sessWhere} AND entry_page IS NOT NULL
       GROUP BY entry_page ORDER BY sessions DESC LIMIT ?`
    )
    .all(...sessParams, limit);

  const sources = await db
    .prepare(
      `SELECT COALESCE(NULLIF(utm_source, ''), NULLIF(referrer_domain, ''), 'Direct') AS source,
              COUNT(*) AS sessions, COUNT(DISTINCT visitor_id) AS visitors
       FROM sessions WHERE ${sessWhere}
       GROUP BY source ORDER BY sessions DESC LIMIT ?`
    )
    .all(...sessParams, limit);

  const channels = await db
    .prepare(
      `SELECT ${channelSql()} AS channel, COUNT(*) AS sessions, COUNT(DISTINCT visitor_id) AS visitors,
              ROUND(AVG(is_bounce) * 100, 1) AS bounce_rate
       FROM sessions WHERE ${sessWhere}
       GROUP BY channel ORDER BY sessions DESC`
    )
    .all(...sessParams);

  const aiAssistants = await aiAssistantSummary(db, siteId, current, previous, { limit, f });

  const referrers = await db
    .prepare(
      `SELECT referrer_domain AS domain, COUNT(*) AS sessions
       FROM sessions WHERE ${sessWhere} AND referrer_domain IS NOT NULL AND referrer_domain != ''
       GROUP BY referrer_domain ORDER BY sessions DESC LIMIT ?`
    )
    .all(...sessParams, limit);

  const campaigns = await db
    .prepare(
      `SELECT utm_source AS source, utm_medium AS medium, utm_campaign AS campaign, COUNT(*) AS sessions
       FROM sessions WHERE ${sessWhere} AND utm_campaign IS NOT NULL AND utm_campaign != ''
       GROUP BY utm_source, utm_medium, utm_campaign ORDER BY sessions DESC LIMIT ?`
    )
    .all(...sessParams, limit);

  const countries = await db
    .prepare(
      `SELECT country, COUNT(*) AS sessions
       FROM sessions WHERE ${sessWhere} AND country IS NOT NULL AND country != ''
       GROUP BY country ORDER BY sessions DESC LIMIT ?`
    )
    .all(...sessParams, limit);

  const devices = await db
    .prepare(
      `SELECT device_type AS device, COUNT(*) AS sessions
       FROM sessions WHERE ${sessWhere} AND device_type IS NOT NULL AND device_type != ''
       GROUP BY device_type ORDER BY sessions DESC`
    )
    .all(...sessParams);

  const events = await db
    .prepare(
      `SELECT e.name, COUNT(*) AS count, COUNT(DISTINCT e.visitor_id) AS visitors
       FROM events e
       INNER JOIN sessions s ON s.id = e.session_id
       WHERE e.site_id = ? AND e.timestamp >= ? AND e.timestamp < ?${fS.sql}
       GROUP BY e.name ORDER BY count DESC LIMIT ?`
    )
    .all(siteId, current.from, current.endExclusive, ...fS.params, limit);

  const conversions = await conversionSummary(db, siteId, current, previous, { limit, fS });

  return {
    window: { from: current.from, to: current.to },
    previous_window: { from: previous.from, to: previous.to },
    totals,
    previous_totals: prev,
    change_pct: {
      visitors: pctChange(totals.visitors, prev.visitors),
      sessions: pctChange(totals.sessions, prev.sessions),
      pageviews: pctChange(totals.pageviews, prev.pageviews),
      bounce_rate: pctChange(totals.bounce_rate, prev.bounce_rate),
      avg_duration_s: pctChange(totals.avg_duration_s, prev.avg_duration_s),
    },
    daily,
    top_pages: topPages,
    entry_pages: entryPages,
    channels,
    ai_assistants: aiAssistants,
    sources,
    referrers,
    campaigns,
    countries,
    devices,
    events,
    conversions,
  };
}

/**
 * Sessions referred by AI assistants (ChatGPT, Perplexity, Gemini, Claude, ...):
 * totals vs the previous window, per assistant, and the pages they land on.
 * This is the AEO/GEO view: which answers cite the site, and where they send people.
 */
export async function aiAssistantSummary(db, siteId, current, previous, { limit, f }) {
  const ai = aiAssistantSql();
  const where = `site_id = ? AND started_at >= ? AND started_at < ?${f.sql} AND ${ai} IS NOT NULL`;
  const count = async (win) =>
    (await db.prepare(`SELECT COUNT(*) AS n, COUNT(DISTINCT visitor_id) AS v FROM sessions WHERE ${where}`)
      .get(siteId, win.from, win.endExclusive, ...f.params)) || { n: 0, v: 0 };
  const cur = await count(current);
  const prev = await count(previous);
  const byAssistant = await db
    .prepare(
      `SELECT ${ai} AS assistant, COUNT(*) AS sessions, COUNT(DISTINCT visitor_id) AS visitors,
              ROUND(AVG(is_bounce) * 100, 1) AS bounce_rate
       FROM sessions WHERE ${where}
       GROUP BY assistant ORDER BY sessions DESC`
    )
    .all(siteId, current.from, current.endExclusive, ...f.params);
  const landingPages = await db
    .prepare(
      `SELECT entry_page AS path, ${ai} AS assistant, COUNT(*) AS sessions
       FROM sessions WHERE ${where} AND entry_page IS NOT NULL
       GROUP BY entry_page, assistant ORDER BY sessions DESC LIMIT ?`
    )
    .all(siteId, current.from, current.endExclusive, ...f.params, limit);
  return {
    sessions: cur.n || 0,
    visitors: cur.v || 0,
    previous_sessions: prev.n || 0,
    change_pct: pctChange(cur.n, prev.n),
    by_assistant: byAssistant,
    landing_pages: landingPages,
  };
}

async function conversionSummary(db, siteId, current, previous, { limit, fS }) {
  // Conversions without a matched session still count unless a session filter applies.
  const join = fS.sql ? 'INNER JOIN sessions s ON s.id = c.session_id' : '';
  const totalsFor = async (win) => {
    const row = await db
      .prepare(
        `SELECT COUNT(*) AS count, COALESCE(SUM(c.amount), 0) AS revenue
         FROM conversions c ${join}
         WHERE c.site_id = ? AND c.status = 'completed' AND c.created_at >= ? AND c.created_at < ?${fS.sql}`
      )
      .get(siteId, win.from, win.endExclusive, ...fS.params);
    return { count: row?.count || 0, revenue_cents: row?.revenue || 0 };
  };
  const cur = await totalsFor(current);
  const prev = await totalsFor(previous);
  const bySource = await db
    .prepare(
      `SELECT COALESCE(NULLIF(c.utm_source, ''), NULLIF(c.referrer_domain, ''), 'Direct') AS source,
              COUNT(*) AS count, COALESCE(SUM(c.amount), 0) AS revenue_cents
       FROM conversions c ${join}
       WHERE c.site_id = ? AND c.status = 'completed' AND c.created_at >= ? AND c.created_at < ?${fS.sql}
       GROUP BY source ORDER BY revenue_cents DESC LIMIT ?`
    )
    .all(siteId, current.from, current.endExclusive, ...fS.params, limit);
  const byChannel = await db
    .prepare(
      `SELECT ${channelSql('c')} AS channel, COUNT(*) AS count, COALESCE(SUM(c.amount), 0) AS revenue_cents
       FROM conversions c ${join}
       WHERE c.site_id = ? AND c.status = 'completed' AND c.created_at >= ? AND c.created_at < ?${fS.sql}
       GROUP BY channel ORDER BY revenue_cents DESC`
    )
    .all(siteId, current.from, current.endExclusive, ...fS.params);
  const currency = await db
    .prepare(`SELECT currency FROM conversions WHERE site_id = ? AND status = 'completed' ORDER BY created_at DESC LIMIT 1`)
    .get(siteId);
  return {
    ...cur,
    currency: currency?.currency || null,
    previous: prev,
    change_pct: { count: pctChange(cur.count, prev.count), revenue: pctChange(cur.revenue_cents, prev.revenue_cents) },
    by_source: bySource,
    by_channel: byChannel,
  };
}

// ───── Google Search Console (stored by gsc-sync) ─────

function weighted(row, prefix = '') {
  const clicks = row?.[`${prefix}clicks`] || 0;
  const impressions = row?.[`${prefix}impressions`] || 0;
  const posNum = row?.[`${prefix}pos_num`] || 0;
  return {
    clicks,
    impressions,
    ctr: impressions ? round((clicks / impressions) * 100, 2) : 0,
    position: impressions ? round(posNum / impressions, 1) : null,
  };
}

const PERIOD_SUMS = `
  SUM(CASE WHEN date BETWEEN ? AND ? THEN clicks ELSE 0 END) AS clicks,
  SUM(CASE WHEN date BETWEEN ? AND ? THEN impressions ELSE 0 END) AS impressions,
  SUM(CASE WHEN date BETWEEN ? AND ? THEN position * impressions ELSE 0 END) AS pos_num,
  SUM(CASE WHEN date BETWEEN ? AND ? THEN clicks ELSE 0 END) AS prev_clicks,
  SUM(CASE WHEN date BETWEEN ? AND ? THEN impressions ELSE 0 END) AS prev_impressions,
  SUM(CASE WHEN date BETWEEN ? AND ? THEN position * impressions ELSE 0 END) AS prev_pos_num`;

function periodParams(cur, prev) {
  return [
    cur.from, cur.to, cur.from, cur.to, cur.from, cur.to,
    prev.from, prev.to, prev.from, prev.to, prev.from, prev.to,
  ];
}

export async function googleSearchSummary(db, siteId, { days = 7, limit = 10, now, detail = false } = {}) {
  const link = await db.prepare('SELECT * FROM gsc_site_links WHERE site_id = ?').get(siteId);
  if (!link) return { linked: false };

  const { current, previous } = searchWindows(days, now);
  const pp = periodParams(current, previous);
  const base = {
    linked: true,
    property: link.gsc_property,
    status: link.status,
    last_sync_at: link.last_sync_at,
    last_error: link.last_error || null,
    window: current,
    previous_window: previous,
    note: 'Search Console data lags about 2 days; the window ends 2 days ago.',
  };

  const totalsRow = await db.prepare(`SELECT ${PERIOD_SUMS} FROM gsc_daily_totals WHERE site_id = ?`).get(...pp, siteId);
  const totals = weighted(totalsRow);
  const prevTotals = weighted(totalsRow, 'prev_');

  const queryRows = await db
    .prepare(
      `SELECT query, ${PERIOD_SUMS}
       FROM gsc_daily WHERE site_id = ? AND date BETWEEN ? AND ?
       GROUP BY query`
    )
    .all(...pp, siteId, previous.from, current.to);
  const queries = queryRows.map((r) => {
    const cur = weighted(r);
    const prev = weighted(r, 'prev_');
    return {
      query: r.query,
      ...cur,
      prev_clicks: prev.clicks,
      prev_position: prev.position,
      delta_clicks: cur.clicks - prev.clicks,
    };
  });

  const byClicks = queries
    .filter((q) => q.clicks > 0 || q.impressions > 0)
    .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);
  // Page 1 bottom / page 2 queries with real impressions and weak CTR: the cheapest wins.
  const opportunities = queries
    .filter((q) => q.position != null && q.position >= 4 && q.position <= 20 && q.impressions >= 10)
    .sort((a, b) => b.impressions - a.impressions);
  const winners = queries.filter((q) => q.delta_clicks > 0).sort((a, b) => b.delta_clicks - a.delta_clicks);
  const losers = queries.filter((q) => q.delta_clicks < 0).sort((a, b) => a.delta_clicks - b.delta_clicks);

  const pageRows = await db
    .prepare(
      `SELECT page, ${PERIOD_SUMS}
       FROM gsc_daily_pages WHERE site_id = ? AND date BETWEEN ? AND ?
       GROUP BY page`
    )
    .all(...pp, siteId, previous.from, current.to);
  const pages = pageRows
    .map((r) => {
      const cur = weighted(r);
      const prev = weighted(r, 'prev_');
      return { page: r.page, ...cur, prev_clicks: prev.clicks, delta_clicks: cur.clicks - prev.clicks };
    })
    .filter((p) => p.clicks > 0 || p.impressions > 0)
    .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);

  const out = {
    ...base,
    totals,
    previous_totals: prevTotals,
    change_pct: {
      clicks: pctChange(totals.clicks, prevTotals.clicks),
      impressions: pctChange(totals.impressions, prevTotals.impressions),
    },
    top_queries: byClicks.slice(0, limit),
    top_pages: pages.slice(0, limit),
    opportunities: opportunities.slice(0, limit),
    winners: winners.slice(0, limit),
    losers: losers.slice(0, limit),
  };

  if (detail) {
    out.daily = await db
      .prepare(
        `SELECT date, clicks, impressions, ROUND(position, 1) AS position
         FROM gsc_daily_totals WHERE site_id = ? AND date BETWEEN ? AND ? ORDER BY date ASC`
      )
      .all(siteId, current.from, current.to);
    out.countries = await db
      .prepare(
        `SELECT country, SUM(clicks) AS clicks, SUM(impressions) AS impressions
         FROM gsc_daily_countries WHERE site_id = ? AND date BETWEEN ? AND ?
         GROUP BY country ORDER BY impressions DESC LIMIT ?`
      )
      .all(siteId, current.from, current.to, limit);
    out.devices = await db
      .prepare(
        `SELECT device, SUM(clicks) AS clicks, SUM(impressions) AS impressions
         FROM gsc_daily_devices WHERE site_id = ? AND date BETWEEN ? AND ?
         GROUP BY device ORDER BY impressions DESC`
      )
      .all(siteId, current.from, current.to);
  }
  return out;
}

// ───── Bing Webmaster (stored by bing-sync) ─────

export async function bingSearchSummary(db, siteId, { days = 7, limit = 10, now, detail = false } = {}) {
  const link = await db.prepare('SELECT * FROM bing_site_links WHERE site_id = ?').get(siteId);
  if (!link) return { linked: false };

  const { current, previous } = trafficWindows(days, now);
  const totalsRow = await db
    .prepare(
      `SELECT
         SUM(CASE WHEN date BETWEEN ? AND ? THEN clicks ELSE 0 END) AS clicks,
         SUM(CASE WHEN date BETWEEN ? AND ? THEN impressions ELSE 0 END) AS impressions,
         SUM(CASE WHEN date BETWEEN ? AND ? THEN clicks ELSE 0 END) AS prev_clicks,
         SUM(CASE WHEN date BETWEEN ? AND ? THEN impressions ELSE 0 END) AS prev_impressions
       FROM bing_daily WHERE site_id = ?`
    )
    .get(current.from, current.to, current.from, current.to, previous.from, previous.to, previous.from, previous.to, siteId);
  const totals = weighted({ clicks: totalsRow?.clicks, impressions: totalsRow?.impressions, pos_num: 0 });
  const prevTotals = weighted({ clicks: totalsRow?.prev_clicks, impressions: totalsRow?.prev_impressions, pos_num: 0 });
  delete totals.position;
  delete prevTotals.position;

  const rank = (table, col) =>
    db
      .prepare(
        `SELECT ${col} AS name, SUM(clicks) AS clicks, SUM(impressions) AS impressions,
                CASE WHEN SUM(impressions) > 0
                  THEN ROUND(SUM(avg_impression_position * impressions) / SUM(impressions), 1) END AS position
         FROM ${table} WHERE site_id = ? AND date BETWEEN ? AND ?
         GROUP BY ${col} ORDER BY clicks DESC, impressions DESC LIMIT ?`
      )
      .all(siteId, current.from, current.to, limit);

  const crawl = await db
    .prepare(
      `SELECT date, crawled_pages, crawl_errors, in_index, in_links, code_2xx, code_4xx, code_5xx, blocked_robots
       FROM bing_crawl WHERE site_id = ? ORDER BY date DESC LIMIT ?`
    )
    .all(siteId, detail ? 14 : 1);

  return {
    linked: true,
    url: link.bing_url,
    status: link.status,
    last_sync_at: link.last_sync_at,
    last_error: link.last_error || null,
    window: { from: current.from, to: current.to },
    totals,
    previous_totals: prevTotals,
    change_pct: {
      clicks: pctChange(totals.clicks, prevTotals.clicks),
      impressions: pctChange(totals.impressions, prevTotals.impressions),
    },
    top_queries: (await rank('bing_queries', 'query')).map(({ name, ...r }) => ({ query: name, ...r })),
    top_pages: (await rank('bing_pages', 'page')).map(({ name, ...r }) => ({ page: name, ...r })),
    crawl: detail ? crawl : crawl[0] || null,
  };
}

// ───── Google Analytics 4 (stored by ga4-sync) ─────

/**
 * GA4 is synced through yesterday, so its window ends yesterday. Sources are
 * also run through the AI-assistant classifier, so GA4's view of AI referrals
 * can be compared with the first-party tracker's.
 */
export async function ga4Summary(db, siteId, { days = 7, limit = 10, now, detail = false } = {}) {
  const link = await db.prepare('SELECT * FROM ga4_site_links WHERE site_id = ?').get(siteId);
  if (!link) return { linked: false };
  const { current, previous } = searchWindows(days, now, 1);

  const totalsFor = async (win) => {
    const r = await db
      .prepare(
        `SELECT COALESCE(SUM(sessions), 0) AS sessions, COALESCE(SUM(users), 0) AS users,
                COALESCE(SUM(new_users), 0) AS new_users, COALESCE(SUM(pageviews), 0) AS pageviews,
                COALESCE(SUM(engaged_sessions), 0) AS engaged_sessions,
                COALESCE(SUM(avg_session_duration * sessions), 0) AS dur_num,
                COALESCE(SUM(key_events), 0) AS key_events
         FROM ga4_daily WHERE site_id = ? AND date BETWEEN ? AND ?`
      )
      .get(siteId, win.from, win.to);
    return {
      sessions: r?.sessions || 0,
      users: r?.users || 0,
      new_users: r?.new_users || 0,
      pageviews: r?.pageviews || 0,
      engagement_rate: r?.sessions ? round((r.engaged_sessions / r.sessions) * 100, 1) : 0,
      avg_session_duration_s: r?.sessions ? Math.round(r.dur_num / r.sessions) : 0,
      key_events: round(r?.key_events || 0, 1),
    };
  };
  const totals = await totalsFor(current);
  const prev = await totalsFor(previous);

  const channels = await db
    .prepare(
      `SELECT channel_group AS channel, SUM(sessions) AS sessions, SUM(engaged_sessions) AS engaged_sessions,
              ROUND(SUM(key_events), 1) AS key_events
       FROM ga4_daily_channels WHERE site_id = ? AND date BETWEEN ? AND ?
       GROUP BY channel_group ORDER BY sessions DESC`
    )
    .all(siteId, current.from, current.to);

  const sourceRows = await db
    .prepare(
      `SELECT source, medium, SUM(sessions) AS sessions, ROUND(SUM(key_events), 1) AS key_events
       FROM ga4_daily_channels WHERE site_id = ? AND date BETWEEN ? AND ?
       GROUP BY source, medium ORDER BY sessions DESC`
    )
    .all(siteId, current.from, current.to);

  const aiByAssistant = new Map();
  for (const r of sourceRows) {
    const assistant = classifyAiAssistant({ referrer_domain: r.source, utm_source: r.source });
    if (!assistant) continue;
    const a = aiByAssistant.get(assistant) || { assistant, sessions: 0, key_events: 0 };
    a.sessions += r.sessions || 0;
    a.key_events = round(a.key_events + (r.key_events || 0), 1);
    aiByAssistant.set(assistant, a);
  }
  const ai = [...aiByAssistant.values()].sort((a, b) => b.sessions - a.sessions);

  const topPages = await db
    .prepare(
      `SELECT page_path AS path, SUM(pageviews) AS pageviews, SUM(users) AS users
       FROM ga4_daily_pages WHERE site_id = ? AND date BETWEEN ? AND ?
       GROUP BY page_path ORDER BY pageviews DESC LIMIT ?`
    )
    .all(siteId, current.from, current.to, limit);
  const landingPages = await db
    .prepare(
      `SELECT landing_page AS path, SUM(sessions) AS sessions,
              CASE WHEN SUM(sessions) > 0 THEN ROUND(SUM(engaged_sessions) * 100.0 / SUM(sessions), 1) ELSE 0 END AS engagement_rate,
              ROUND(SUM(key_events), 1) AS key_events
       FROM ga4_daily_landing_pages WHERE site_id = ? AND date BETWEEN ? AND ?
       GROUP BY landing_page ORDER BY sessions DESC LIMIT ?`
    )
    .all(siteId, current.from, current.to, limit);

  const out = {
    linked: true,
    property_id: link.property_id,
    property_name: link.property_name,
    status: link.status,
    last_sync_at: link.last_sync_at,
    last_error: link.last_error || null,
    window: current,
    previous_window: previous,
    totals,
    previous_totals: prev,
    change_pct: {
      sessions: pctChange(totals.sessions, prev.sessions),
      users: pctChange(totals.users, prev.users),
      pageviews: pctChange(totals.pageviews, prev.pageviews),
      key_events: pctChange(totals.key_events, prev.key_events),
    },
    channels,
    ai_assistants: { sessions: ai.reduce((n, a) => n + a.sessions, 0), by_assistant: ai },
    top_sources: sourceRows.slice(0, limit),
    top_pages: topPages,
    landing_pages: landingPages,
  };
  if (detail) {
    out.daily = await db
      .prepare(
        `SELECT date, sessions, users, pageviews, engaged_sessions, ROUND(key_events, 1) AS key_events
         FROM ga4_daily WHERE site_id = ? AND date BETWEEN ? AND ? ORDER BY date ASC`
      )
      .all(siteId, current.from, current.to);
  }
  return out;
}

// ───── request helpers shared by the /api/agent routes ─────

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * days/limit, or an explicit from/to (YYYY-MM-DD, at most MAX_DAYS long, to
 * not after today), plus any session filters. The previous period is always
 * the same length right before the window.
 */
export function agentParams(query = {}, { defaultDays = 7, today = new Date() } = {}) {
  const out = {
    days: clampInt(query.days, { min: 1, max: MAX_DAYS, fallback: defaultDays }),
    limit: clampInt(query.limit, { min: 1, max: MAX_LIMIT, fallback: 10 }),
    now: undefined,
    filters: {},
  };
  const from = String(query.from || '');
  const to = String(query.to || '');
  if (ISO_DAY.test(from) && ISO_DAY.test(to)) {
    const a = Date.parse(`${from}T00:00:00Z`);
    const todayIso = today.toISOString().slice(0, 10);
    const bIso = to > todayIso ? todayIso : to;
    const b = Date.parse(`${bIso}T00:00:00Z`);
    if (Number.isFinite(a) && Number.isFinite(b) && a <= b) {
      out.days = Math.min(MAX_DAYS, Math.round((b - a) / 86400000) + 1);
      out.now = new Date(`${bIso}T12:00:00Z`);
    }
  }
  for (const key of AGENT_FILTER_KEYS) {
    const v = query[key];
    if (typeof v === 'string' && v.trim()) out.filters[key] = v.trim().slice(0, 200);
  }
  if (typeof query.page === 'string' && query.page.trim()) out.filters.entry_page = query.page.trim().slice(0, 500);
  return out;
}

export async function loadAgentSite(db, siteId) {
  return db.prepare('SELECT id, name, domain, kind FROM sites WHERE id = ?').get(siteId);
}
