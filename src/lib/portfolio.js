/**
 * One sheet across every product a user owns: sessions, change, search
 * clicks, AI-assistant visits and channel mix per product, plus portfolio
 * totals and a daily series. All queries run one after another (D1 on
 * Workers dislikes parallel statements) and are scoped by user_id.
 */
import { buildFilter, pctChange, round } from './agent-data';
import { channelSql, aiAssistantSql } from './channels';
import { fillDailySeries } from './session-filters';
import { SITE_KINDS } from './site-kinds';
import { setupChecklist } from './setup';
import { combineRatings } from './app-report';

export const PORTFOLIO_PERIODS = { '24h': 1, '7d': 7, '30d': 30, '90d': 90, '12m': 365 };
export const COMPARE_MODES = ['previous', 'year', 'none'];
export const PORTFOLIO_FILTER_KEYS = ['channel_group', 'ai_assistant', 'country', 'device'];
const MAX_SPAN_DAYS = 400;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function isoDay(date) {
  return date.toISOString().slice(0, 10);
}

function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return isoDay(d);
}

function shiftYear(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + n);
  return isoDay(d);
}

function spanDays(from, to) {
  return Math.round((new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / 86400000) + 1;
}

function previousOf(win, compare) {
  if (compare === 'none') return null;
  if (compare === 'year') return { from: shiftYear(win.from, -1), to: shiftYear(win.to, -1) };
  const len = spanDays(win.from, win.to);
  const to = addDays(win.from, -1);
  return { from: addDays(to, -(len - 1)), to };
}

/**
 * Current, previous and search windows. A valid from/to wins over a preset;
 * the search window ends two days ago because Search Console lags.
 */
export function resolvePortfolioWindows({ period = '30d', from, to, compare = 'previous' } = {}, now = new Date()) {
  const today = isoDay(now);
  const mode = COMPARE_MODES.includes(compare) ? compare : 'previous';
  let current;
  if (DAY.test(from || '') && DAY.test(to || '') && from <= to && spanDays(from, to) <= MAX_SPAN_DAYS) {
    current = { from, to: to > today ? today : to };
  } else {
    const days = PORTFOLIO_PERIODS[period] || 30;
    current = { from: addDays(today, -(days - 1)), to: today };
  }
  const len = spanDays(current.from, current.to);
  const searchEnd = addDays(today, -2);
  const sTo = current.to < searchEnd ? current.to : searchEnd;
  const search = { from: addDays(sTo, -(len - 1)), to: sTo };
  return {
    current,
    previous: previousOf(current, mode),
    search,
    searchPrevious: previousOf(search, mode),
    compare: mode,
    days: len,
  };
}

const bounds = (win) => [win.from, addDays(win.to, 1)];

export async function portfolioSummary(db, userId, opts = {}) {
  const { kind = '', excludeInternal = true, filters = {}, now = new Date() } = opts;
  const w = resolvePortfolioWindows(opts, now);

  const allSites = await db
    .prepare('SELECT id, name, domain, kind, created_at FROM sites WHERE user_id = ? ORDER BY created_at ASC')
    .all(userId);

  const kinds = {};
  for (const s of allSites) kinds[s.kind || 'website'] = (kinds[s.kind || 'website'] || 0) + 1;

  const kindKey = kind && SITE_KINDS[kind] ? kind : '';
  const sites = kindKey ? allSites.filter((s) => (s.kind || 'website') === kindKey) : allSites;

  const base = {
    window: w.current,
    previous_window: w.previous,
    search_window: w.search,
    compare: w.compare,
    days: w.days,
    kind: kindKey || null,
    exclude_internal: !!excludeInternal,
    filters,
    kinds: { all: allSites.length, ...kinds },
  };

  if (!sites.length) {
    return {
      ...base,
      totals: emptyTotals(),
      daily: fillDailySeries([], w.current.from, w.current.to).map((d) => ({ date: d.date, sessions: 0 })),
      channels: [],
      ai: { by_assistant: [], top: [] },
      products: [],
    };
  }

  // Every query below is limited to this user's (kind-filtered) sites.
  const scope = kindKey
    ? { sql: 'site_id IN (SELECT id FROM sites WHERE user_id = ? AND kind = ?)', params: [userId, kindKey] }
    : { sql: 'site_id IN (SELECT id FROM sites WHERE user_id = ?)', params: [userId] };
  const f = buildFilter(excludeInternal, filters, '');
  const where = (win) => ({
    sql: `${scope.sql} AND started_at >= ? AND started_at < ?${f.sql}`,
    params: [...scope.params, ...bounds(win), ...f.params],
  });

  const cur = where(w.current);
  const totalsRows = await db
    .prepare(
      `SELECT site_id, COUNT(*) AS sessions, COUNT(DISTINCT visitor_id) AS visitors,
              COALESCE(SUM(page_count), 0) AS pageviews, COALESCE(SUM(is_bounce), 0) AS bounces
       FROM sessions WHERE ${cur.sql} GROUP BY site_id`
    )
    .all(...cur.params);

  let prevRows = [];
  if (w.previous) {
    const prev = where(w.previous);
    prevRows = await db
      .prepare(`SELECT site_id, COUNT(*) AS sessions FROM sessions WHERE ${prev.sql} GROUP BY site_id`)
      .all(...prev.params);
  }

  const chExpr = channelSql('');
  const channelRows = await db
    .prepare(
      `SELECT site_id, ${chExpr} AS channel, COUNT(*) AS sessions
       FROM sessions WHERE ${cur.sql} GROUP BY site_id, channel`
    )
    .all(...cur.params);

  const aiExpr = aiAssistantSql('');
  const aiRows = await db
    .prepare(
      `SELECT site_id, ${aiExpr} AS assistant, COALESCE(entry_page, '/') AS entry_page, COUNT(*) AS sessions
       FROM sessions WHERE ${cur.sql} AND ${aiExpr} IS NOT NULL
       GROUP BY site_id, assistant, entry_page ORDER BY sessions DESC`
    )
    .all(...cur.params);

  const dailyRows = await db
    .prepare(
      `SELECT date(started_at) AS date, COUNT(*) AS sessions
       FROM sessions WHERE ${cur.sql} GROUP BY date(started_at) ORDER BY date ASC`
    )
    .all(...cur.params);

  const gscRows = await db
    .prepare(
      `SELECT site_id, COALESCE(SUM(clicks), 0) AS clicks, COALESCE(SUM(impressions), 0) AS impressions
       FROM gsc_daily_totals WHERE ${scope.sql} AND date BETWEEN ? AND ? GROUP BY site_id`
    )
    .all(...scope.params, w.search.from, w.search.to);

  let gscPrevRows = [];
  if (w.searchPrevious) {
    gscPrevRows = await db
      .prepare(
        `SELECT site_id, COALESCE(SUM(clicks), 0) AS clicks
         FROM gsc_daily_totals WHERE ${scope.sql} AND date BETWEEN ? AND ? GROUP BY site_id`
      )
      .all(...scope.params, w.searchPrevious.from, w.searchPrevious.to);
  }

  const ga4Rows = await db
    .prepare(
      `SELECT site_id, COALESCE(SUM(sessions), 0) AS sessions
       FROM ga4_daily WHERE ${scope.sql} AND date BETWEEN ? AND ? GROUP BY site_id`
    )
    .all(...scope.params, w.current.from, w.current.to);

  const linkSets = {};
  for (const table of ['gsc_site_links', 'bing_site_links', 'ga4_site_links']) {
    const rows = await db.prepare(`SELECT site_id FROM ${table} WHERE ${scope.sql}`).all(...scope.params);
    linkSets[table] = new Set(rows.map((r) => r.site_id));
  }

  const byId = (rows) => new Map(rows.map((r) => [r.site_id, r]));
  const totalsMap = byId(totalsRows);
  const prevMap = byId(prevRows);
  const gscMap = byId(gscRows);
  const gscPrevMap = byId(gscPrevRows);
  const ga4Map = byId(ga4Rows);

  const channelsBySite = new Map();
  const channelTotals = new Map();
  for (const r of channelRows) {
    if (!channelsBySite.has(r.site_id)) channelsBySite.set(r.site_id, []);
    channelsBySite.get(r.site_id).push({ name: r.channel, sessions: r.sessions });
    channelTotals.set(r.channel, (channelTotals.get(r.channel) || 0) + r.sessions);
  }

  const aiBySite = new Map();
  const aiByAssistant = new Map();
  for (const r of aiRows) {
    aiBySite.set(r.site_id, (aiBySite.get(r.site_id) || 0) + r.sessions);
    aiByAssistant.set(r.assistant, (aiByAssistant.get(r.assistant) || 0) + r.sessions);
  }

  // Store icons for apps and extensions (Chrome first, then Apple, then Play).
  const iconRows = await db
    .prepare(
      `SELECT l.site_id, l.store, l.icon_url FROM app_links l JOIN sites s ON s.id = l.site_id
       WHERE s.user_id = ?`
    )
    .all(userId);
  const STORE_ORDER = ['chrome_web_store', 'app_store', 'google_play'];
  const iconBySite = new Map();
  const storesBySite = new Map();
  for (const r of iconRows.sort((a, b) => STORE_ORDER.indexOf(a.store) - STORE_ORDER.indexOf(b.store))) {
    if (r.icon_url && !iconBySite.has(r.site_id)) iconBySite.set(r.site_id, r.icon_url);
    storesBySite.set(r.site_id, [...(storesBySite.get(r.site_id) || []), r.store]);
  }

  const names = new Map(sites.map((s) => [s.id, s.name]));
  const products = sites.map((s) => {
    const t = totalsMap.get(s.id) || {};
    const sessions = t.sessions || 0;
    const prevSessions = w.previous ? prevMap.get(s.id)?.sessions || 0 : null;
    const channels = (channelsBySite.get(s.id) || [])
      .sort((a, b) => b.sessions - a.sessions)
      .map((c) => ({ ...c, share_pct: sessions ? round((c.sessions / sessions) * 100, 1) : 0 }));
    const gsc = gscMap.get(s.id);
    const kindKeyForSite = s.kind || 'website';
    return {
      id: s.id,
      name: s.name,
      domain: s.domain,
      kind: kindKeyForSite,
      kind_label: SITE_KINDS[kindKeyForSite] || 'Website',
      // A store icon if one is known; otherwise the page shows the domain's favicon.
      icon_url: iconBySite.get(s.id) || null,
      stores: storesBySite.get(s.id) || [],
      sessions,
      prev_sessions: prevSessions,
      change_pct: w.previous ? pctChange(sessions, prevSessions) : null,
      visitors: t.visitors || 0,
      pageviews: t.pageviews || 0,
      bounce_rate: sessions ? round((t.bounces / sessions) * 100, 1) : 0,
      search_clicks: linkSets.gsc_site_links.has(s.id) ? gsc?.clicks || 0 : null,
      search_impressions: linkSets.gsc_site_links.has(s.id) ? gsc?.impressions || 0 : null,
      prev_search_clicks: linkSets.gsc_site_links.has(s.id) && w.searchPrevious ? gscPrevMap.get(s.id)?.clicks || 0 : null,
      ga4_sessions: linkSets.ga4_site_links.has(s.id) ? ga4Map.get(s.id)?.sessions || 0 : null,
      ai_sessions: aiBySite.get(s.id) || 0,
      channels,
      top_channels: channels.slice(0, 2),
      integrations: {
        gsc: linkSets.gsc_site_links.has(s.id),
        bing: linkSets.bing_site_links.has(s.id),
        ga4: linkSets.ga4_site_links.has(s.id),
      },
      status: sessions > 0 ? 'tracking' : 'no_data',
      created_at: s.created_at,
    };
  });
  await addProductStatus(db, products, w.current);
  products.sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name));

  const sum = (key) => products.reduce((acc, p) => acc + (p[key] || 0), 0);
  const sessions = sum('sessions');
  const prevSessions = w.previous ? products.reduce((acc, p) => acc + (p.prev_sessions || 0), 0) : null;
  const aiSessions = sum('ai_sessions');
  const anyGsc = products.some((p) => p.integrations.gsc);

  return {
    ...base,
    totals: {
      sessions,
      prev_sessions: prevSessions,
      change_pct: w.previous ? pctChange(sessions, prevSessions) : null,
      visitors: sum('visitors'),
      pageviews: sum('pageviews'),
      search_clicks: anyGsc ? sum('search_clicks') : null,
      search_impressions: anyGsc ? sum('search_impressions') : null,
      prev_search_clicks: anyGsc && w.searchPrevious ? sum('prev_search_clicks') : null,
      ai_sessions: aiSessions,
      ai_share_pct: sessions ? round((aiSessions / sessions) * 100, 1) : 0,
      products: products.length,
      tracking: products.filter((p) => p.status === 'tracking').length,
    },
    daily: fillDailySeries(dailyRows, w.current.from, w.current.to).map((d) => ({ date: d.date, sessions: d.sessions || 0 })),
    channels: [...channelTotals.entries()]
      .map(([name, n]) => ({ name, sessions: n, share_pct: sessions ? round((n / sessions) * 100, 1) : 0 }))
      .sort((a, b) => b.sessions - a.sessions),
    ai: {
      by_assistant: [...aiByAssistant.entries()].map(([name, n]) => ({ name, sessions: n })).sort((a, b) => b.sessions - a.sessions),
      top: aiRows.slice(0, 8).map((r) => ({
        site_id: r.site_id,
        site_name: names.get(r.site_id) || '',
        assistant: r.assistant,
        entry_page: r.entry_page,
        sessions: r.sessions,
      })),
    },
    products,
  };
}

function emptyTotals() {
  return {
    sessions: 0,
    prev_sessions: 0,
    change_pct: 0,
    visitors: 0,
    pageviews: 0,
    search_clicks: null,
    search_impressions: null,
    prev_search_clicks: null,
    ai_sessions: 0,
    ai_share_pct: 0,
    products: 0,
    tracking: 0,
  };
}

/** Read and clean portfolio options from a query string. */
export function portfolioParams(query = {}) {
  const filters = {};
  for (const key of PORTFOLIO_FILTER_KEYS) {
    const v = query[key];
    if (typeof v === 'string' && v.trim() && v.length <= 100) filters[key] = v.trim();
  }
  const ex = String(query.exclude_internal ?? '1');
  return {
    period: PORTFOLIO_PERIODS[query.period] ? query.period : '30d',
    from: typeof query.from === 'string' ? query.from : undefined,
    to: typeof query.to === 'string' ? query.to : undefined,
    compare: COMPARE_MODES.includes(query.compare) ? query.compare : 'previous',
    kind: typeof query.kind === 'string' && SITE_KINDS[query.kind] ? query.kind : '',
    excludeInternal: !(ex === '0' || ex === 'false' || ex === 'no'),
    filters,
  };
}

const STORE_KINDS = ['extension', 'ios_app', 'android_app'];

/**
 * What the Products page says for products without visits in the period:
 * the next setup step if one is left, otherwise their own numbers (store
 * users, rating and downloads; booking count). A product with no visits is
 * not "not set up": an app or extension has no website visits at all.
 */
async function addProductStatus(db, products, window) {
  const end = `${window.to} 23:59:59`;
  for (const p of products) {
    if (p.status === 'tracking') continue;
    const site = await db.prepare('SELECT * FROM sites WHERE id = ?').get(p.id);
    const s = await setupChecklist(db, site);
    p.setup = {
      complete: s.complete,
      done: s.done,
      total: s.total,
      next: s.next ? { title: s.next.title, href: s.next.href, status: s.next.status } : null,
    };

    if (STORE_KINDS.includes(p.kind)) {
      const rows = await db
        .prepare('SELECT store, date, installs, active_devices, rating_avg, rating_count FROM app_daily WHERE site_id = ? ORDER BY date')
        .all(p.id);
      const latest = (store, key) => [...rows].reverse().find((r) => r.store === store && r[key] != null);
      const stores = [...new Set(rows.map((r) => r.store))];
      const users = stores.map((st) => latest(st, 'active_devices')).filter(Boolean);
      const rating = combineRatings(
        stores.map((st) => latest(st, 'rating_avg')).filter(Boolean).map((r) => ({ average: r.rating_avg, count: r.rating_count, date: r.date }))
      );
      p.store = {
        has_data: rows.length > 0,
        users: users.length ? users.reduce((n, r) => n + r.active_devices, 0) : null,
        downloads: rows.filter((r) => r.date >= window.from && r.date <= window.to).reduce((n, r) => n + (r.installs || 0), 0),
        rating,
      };
    } else if (p.kind === 'cal_link') {
      const b = await db
        .prepare('SELECT COUNT(*) AS n FROM cal_bookings WHERE site_id = ? AND rescheduled_from IS NULL AND created_at BETWEEN ? AND ?')
        .get(p.id, window.from, end);
      p.bookings = b?.n || 0;
    }
  }
}
