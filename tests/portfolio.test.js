import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb, mockReqRes } from './helpers/db';

let client;
let authUser = null;

vi.mock('@/lib/db', () => ({ getDb: async () => client }));
vi.mock('@/lib/auth', () => ({ getAuthUser: () => authUser }));

const { resolvePortfolioWindows, portfolioSummary, portfolioParams } = await import('@/lib/portfolio');
const { default: portfolioHandler } = await import('@/pages/api/portfolio');
const { default: siteHandler } = await import('@/pages/api/sites/[id]');

const NOW = new Date('2026-12-10T12:00:00Z');

function day(offset) {
  const d = new Date(NOW);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

async function addUser(email) {
  const r = await client.prepare("INSERT INTO users (email, password_hash, name) VALUES (?, 'x', 'T')").run(email);
  return Number(r.lastInsertRowid);
}

async function addSite(userId, domain, kind = 'website') {
  const r = await client.prepare('INSERT INTO sites (user_id, domain, name, kind) VALUES (?, ?, ?, ?)').run(userId, domain, domain, kind);
  return Number(r.lastInsertRowid);
}

let seq = 0;
function session(siteId, offset, { ref = null, utm = null, country = 'US', device = 'desktop', entry = '/', id } = {}) {
  seq += 1;
  const sid = id || `s${seq}`;
  client.raw
    .prepare(
      `INSERT INTO sessions (id, site_id, visitor_id, started_at, last_activity, entry_page, exit_page,
        referrer_domain, utm_source, country, device_type, page_count, is_bounce, duration)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 2, 0, 30)`
    )
    .run(sid, siteId, `v${seq}`, `${day(offset)} 10:00:00`, `${day(offset)} 10:05:00`, entry, entry, ref, utm, country, device);
}

describe('resolvePortfolioWindows', () => {
  it('uses the preset, ending today, with the previous period before it', () => {
    const w = resolvePortfolioWindows({ period: '7d' }, NOW);
    expect(w.current).toEqual({ from: '2026-12-04', to: '2026-12-10' });
    expect(w.previous).toEqual({ from: '2026-11-27', to: '2026-12-03' });
    expect(w.search).toEqual({ from: '2026-12-02', to: '2026-12-08' });
    expect(w.days).toBe(7);
  });

  it('honours a custom range and clamps its end to today', () => {
    const w = resolvePortfolioWindows({ from: '2026-11-01', to: '2026-12-31' }, NOW);
    expect(w.current).toEqual({ from: '2026-11-01', to: '2026-12-10' });
    expect(w.previous.to).toBe('2026-10-31');
  });

  it('ignores a malformed or reversed range', () => {
    expect(resolvePortfolioWindows({ from: '2026-12-09', to: '2026-12-01' }, NOW).days).toBe(30);
    expect(resolvePortfolioWindows({ from: "1' OR 1=1", to: '2026-12-01' }, NOW).days).toBe(30);
  });

  it('compares with the same dates last year, or not at all', () => {
    const y = resolvePortfolioWindows({ period: '7d', compare: 'year' }, NOW);
    expect(y.previous).toEqual({ from: '2025-12-04', to: '2025-12-10' });
    expect(resolvePortfolioWindows({ compare: 'none' }, NOW).previous).toBeNull();
  });
});

describe('portfolioSummary', () => {
  let me;
  let web;
  let ext;
  let other;

  beforeEach(async () => {
    client = createTestDb();
    seq = 0;
    me = await addUser('me@test.local');
    const them = await addUser('them@test.local');
    web = await addSite(me, 'web.test');
    ext = await addSite(me, 'ext.test', 'extension');
    other = await addSite(them, 'theirs.test');

    session(web, 0);
    session(web, -1, { ref: 'chatgpt.com', entry: '/pricing' });
    session(web, -2, { ref: 'www.google.com' });
    session(web, -3, { country: 'PK' }); // internal
    session(web, -9); // previous 7 days
    session(ext, -1, { utm: 'perplexity' });
    session(other, 0);
    session(other, -1);
  });

  it('adds up only this user’s products and ranks them by sessions', async () => {
    const data = await portfolioSummary(client, me, { period: '7d', now: NOW });
    expect(data.products.map((p) => p.name)).toEqual(['web.test', 'ext.test']);
    expect(data.totals.sessions).toBe(4); // 3 web (PK excluded) + 1 extension
    expect(data.totals.prev_sessions).toBe(1);
    expect(data.totals.change_pct).toBe(300);
    expect(data.kinds).toEqual({ all: 2, website: 1, extension: 1 });
    expect(data.daily).toHaveLength(7);
    expect(data.daily.reduce((n, d) => n + d.sessions, 0)).toBe(4);
  });

  it('counts AI assistants per product and across the portfolio', async () => {
    const data = await portfolioSummary(client, me, { period: '7d', now: NOW });
    expect(data.totals.ai_sessions).toBe(2);
    expect(data.totals.ai_share_pct).toBe(50);
    expect(data.ai.by_assistant.map((a) => a.name).sort()).toEqual(['ChatGPT', 'Perplexity']);
    expect(data.ai.top.find((t) => t.assistant === 'ChatGPT')).toMatchObject({ site_name: 'web.test', entry_page: '/pricing', sessions: 1 });
    const webRow = data.products.find((p) => p.id === web);
    expect(webRow.channels.map((c) => c.name).sort()).toEqual(['AI assistants', 'Direct', 'Organic search'].sort());
  });

  it('includes internal traffic when asked', async () => {
    const data = await portfolioSummary(client, me, { period: '7d', now: NOW, excludeInternal: false });
    expect(data.totals.sessions).toBe(5);
  });

  it('filters by kind, channel and country', async () => {
    const ext7 = await portfolioSummary(client, me, { period: '7d', kind: 'extension', now: NOW });
    expect(ext7.products.map((p) => p.id)).toEqual([ext]);
    expect(ext7.totals.sessions).toBe(1);
    expect(ext7.kinds.all).toBe(2); // chip counts ignore the kind filter

    const ai = await portfolioSummary(client, me, { period: '7d', filters: { channel_group: 'AI assistants' }, now: NOW });
    expect(ai.totals.sessions).toBe(2);

    const us = await portfolioSummary(client, me, { period: '7d', filters: { country: 'US' }, now: NOW });
    expect(us.totals.sessions).toBe(4);
  });

  it('shows search clicks only for products linked to Search Console', async () => {
    await client.prepare("INSERT INTO gsc_site_links (site_id, gsc_property) VALUES (?, 'sc-domain:web.test')").run(web);
    await client.prepare('INSERT INTO gsc_daily_totals (site_id, date, clicks, impressions) VALUES (?, ?, 5, 100)').run(web, day(-3));
    await client.prepare('INSERT INTO gsc_daily_totals (site_id, date, clicks, impressions) VALUES (?, ?, 9, 90)').run(web, day(-1)); // inside the 2-day lag
    const data = await portfolioSummary(client, me, { period: '7d', now: NOW });
    const webRow = data.products.find((p) => p.id === web);
    expect(webRow.search_clicks).toBe(5);
    expect(webRow.integrations).toEqual({ gsc: true, bing: false, ga4: false });
    expect(data.products.find((p) => p.id === ext).search_clicks).toBeNull();
    expect(data.totals.search_clicks).toBe(5);
  });

  it('returns an empty sheet for a user with no products', async () => {
    const lonely = await addUser('new@test.local');
    const data = await portfolioSummary(client, lonely, { period: '7d', now: NOW });
    expect(data.products).toEqual([]);
    expect(data.totals.sessions).toBe(0);
    expect(data.daily).toHaveLength(7);
  });
});

describe('GET /api/portfolio', () => {
  beforeEach(async () => {
    client = createTestDb();
  });

  it('needs a signed-in user', async () => {
    authUser = null;
    const { req, res } = mockReqRes({ query: {} });
    await portfolioHandler(req, res);
    expect(res.statusCode).toBe(401);
  });

  it('answers with the signed-in user’s sheet and no caching', async () => {
    const me = await addUser('me@test.local');
    await addSite(me, 'web.test');
    authUser = { userId: me };
    const { req, res } = mockReqRes({ query: { period: '90d', kind: 'nonsense' } });
    await portfolioHandler(req, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.days).toBe(90);
    expect(res.body.kind).toBeNull();
    expect(res.headers['cache-control']).toContain('no-store');
  });

  it('cleans its parameters', () => {
    const p = portfolioParams({ period: 'bad', compare: 'year', exclude_internal: '0', country: 'US', city: 'x', kind: 'ios_app' });
    expect(p).toMatchObject({ period: '30d', compare: 'year', excludeInternal: false, kind: 'ios_app', filters: { country: 'US' } });
  });
});

describe('PUT /api/sites/:id kind', () => {
  beforeEach(async () => {
    client = createTestDb();
  });

  it('changes a product’s kind and rejects unknown kinds', async () => {
    const me = await addUser('me@test.local');
    const id = await addSite(me, 'ext.test');
    authUser = { userId: me };

    let call = mockReqRes({ method: 'PUT', query: { id: String(id) }, body: { kind: 'chrome_extension' } });
    await siteHandler(call.req, call.res);
    expect(call.res.statusCode).toBe(200);
    // The old name is still accepted and stored as the new one.
    expect(call.res.body.site.kind).toBe('extension');

    call = mockReqRes({ method: 'PUT', query: { id: String(id) }, body: { kind: 'spaceship' } });
    await siteHandler(call.req, call.res);
    expect(call.res.statusCode).toBe(400);
  });

  it('cannot change someone else’s product', async () => {
    const owner = await addUser('owner@test.local');
    const id = await addSite(owner, 'theirs.test');
    authUser = { userId: await addUser('me@test.local') };
    const call = mockReqRes({ method: 'PUT', query: { id: String(id) }, body: { kind: 'ios_app' } });
    await siteHandler(call.req, call.res);
    expect(call.res.statusCode).toBe(404);
  });
});
