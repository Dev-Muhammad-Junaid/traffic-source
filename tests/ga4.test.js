import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb, seedUserAndSite, mockReqRes } from './helpers/db';

let client;
let authUser = null;
const background = [];

vi.mock('@/lib/db', () => ({ getDb: async () => client }));
vi.mock('@/lib/auth', () => ({ getAuthUser: () => authUser }));
vi.mock('@/lib/background-task', () => ({ scheduleBackgroundTask: (fn) => background.push(fn) }));
vi.mock('@opennextjs/cloudflare', () => ({
  getCloudflareContext: () => {
    throw new Error('not in a worker');
  },
}));

const ga4 = await import('@/lib/ga4');
const sync = await import('@/lib/ga4-sync');
const { saveGscCredentials } = await import('@/lib/gsc');
const { encrypt } = await import('@/lib/crypto');
const tokens = await import('@/lib/agent-tokens');
const { default: callback } = await import('@/pages/api/auth/google/callback');
const { default: connect } = await import('@/pages/api/settings/integrations/ga4/connect');
const { default: linkRoute } = await import('@/pages/api/sites/[id]/ga4/link');
const { default: propertiesRoute } = await import('@/pages/api/sites/[id]/ga4/properties');
const { default: dataRoute } = await import('@/pages/api/sites/[id]/ga4/data');
const { default: agentGa4 } = await import('@/pages/api/agent/ga4');
const { default: agentSummary } = await import('@/pages/api/agent/summary');
const { default: cronRoute } = await import('@/pages/api/cron/ga4-sync');

async function call(handler, opts) {
  const { req, res } = mockReqRes(opts);
  res.redirect = function (url) { this.statusCode = 302; this.headers.location = url; return this; };
  await handler(req, res);
  return res;
}

const day = (n) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};
const ymd = (n) => day(n).replace(/-/g, '');

/** Fake Google: token endpoint, userinfo, Admin accountSummaries, Data runReport. */
function fakeGoogle({ reports = {}, failReport = null } = {}) {
  const calls = [];
  globalThis.fetch = vi.fn(async (url, init = {}) => {
    const u = String(url);
    calls.push({ url: u, body: init.body ? String(init.body) : '' });
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    if (u.startsWith('https://oauth2.googleapis.com/token')) {
      const body = String(init.body);
      if (body.includes('grant_type=authorization_code')) return json({ access_token: 'at-code', refresh_token: 'rt-new' });
      return json({ access_token: 'at-refresh' });
    }
    if (u.includes('/oauth2/v2/userinfo')) return json({ email: 'analytics-owner@example.com' });
    if (u.includes('/accountSummaries')) {
      return json({
        accountSummaries: [
          { account: 'accounts/1', displayName: 'Widgetsflow', propertySummaries: [{ property: 'properties/111111', displayName: 'example.com' }, { property: 'properties/222222', displayName: 'Other app' }] },
        ],
      });
    }
    if (u.includes(':runReport')) {
      const req = JSON.parse(String(init.body));
      const dims = req.dimensions.map((d) => d.name).join(',');
      if (failReport && dims === failReport) return json({ error: { message: 'Property not found' } }, 403);
      const rows = reports[dims] || [];
      return json({
        rowCount: rows.length,
        rows: rows.map((r) => ({
          dimensionValues: r.d.map((value) => ({ value })),
          metricValues: r.m.map((value) => ({ value: String(value) })),
        })),
      });
    }
    return json({ error: { message: `unexpected ${u}` } }, 404);
  });
  return calls;
}

const REPORTS = {
  date: [
    { d: [ymd(2)], m: [100, 80, 30, 250, 60, 95.5, 4] },
    { d: [ymd(3)], m: [50, 40, 10, 120, 30, 60, 1] },
  ],
  'date,sessionDefaultChannelGroup,sessionSource,sessionMedium': [
    { d: [ymd(2), 'Organic Search', 'google', 'organic'], m: [60, 50, 40, 2] },
    { d: [ymd(2), 'Referral', 'chatgpt.com', 'referral'], m: [25, 20, 15, 2] },
    { d: [ymd(3), 'Referral', 'perplexity.ai', 'referral'], m: [5, 5, 3, 0] },
    { d: [ymd(3), 'Direct', '(direct)', '(none)'], m: [45, 35, 27, 1] },
  ],
  'date,pagePath': [
    { d: [ymd(2), '/'], m: [150, 70] },
    { d: [ymd(2), '/services'], m: [100, 50] },
  ],
  'date,landingPage': [
    { d: [ymd(2), '/services'], m: [40, 30, 3] },
  ],
};

beforeEach(async () => {
  client = createTestDb();
  authUser = null;
  background.length = 0;
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function connectedSite() {
  const ids = await seedUserAndSite(client, { domain: 'example.com' });
  await saveGscCredentials({ clientId: 'cid.apps.googleusercontent.com', clientSecret: 'shh-secret' });
  client.raw.prepare('INSERT INTO ga4_connections (user_id, google_email, refresh_token) VALUES (?, ?, ?)').run(ids.userId, 'owner@example.com', encrypt('rt-stored'));
  return ids;
}

describe('GA4 helpers', () => {
  it('normalises property ids and dates, and recognises GA4 state', () => {
    expect(ga4.normalizePropertyId('properties/123456')).toBe('123456');
    expect(ga4.normalizePropertyId('p123456789')).toBe('123456789');
    expect(ga4.normalizePropertyId('abc')).toBeNull();
    expect(ga4.ga4Date('20261209')).toBe('2026-12-09');
    expect(ga4.isGa4State('ga4.abc.1')).toBe(true);
    expect(ga4.isGa4State('abc.1')).toBe(false);
  });

  it('builds a consent URL with analytics.readonly and account selection', () => {
    const url = new URL(ga4.buildGa4AuthUrl({ clientId: 'cid', redirectUri: 'https://a.test/api/auth/google/callback', state: 'ga4.x.1' }));
    expect(url.searchParams.get('scope')).toContain('analytics.readonly');
    expect(url.searchParams.get('scope')).not.toContain('webmasters');
    expect(url.searchParams.get('prompt')).toBe('consent select_account');
    expect(url.searchParams.get('access_type')).toBe('offline');
  });

  it('runGa4Report maps rows by name and pages through results', async () => {
    let page = 0;
    globalThis.fetch = vi.fn(async (url, init) => {
      const body = JSON.parse(init.body);
      expect(body.offset).toBe(page * 2);
      page++;
      const rows = page === 1 ? [['20261201', '5'], ['20261202', '6']] : [['20261203', '7']];
      return new Response(JSON.stringify({
        rowCount: 3,
        rows: rows.map(([d, m]) => ({ dimensionValues: [{ value: d }], metricValues: [{ value: m }] })),
      }));
    });
    const rows = await ga4.runGa4Report('at', '1', { startDate: 'a', endDate: 'b', dimensions: ['date'], metrics: ['sessions'], limit: 2 });
    expect(rows).toEqual([{ date: '20261201', sessions: 5 }, { date: '20261202', sessions: 6 }, { date: '20261203', sessions: 7 }]);
  });
});

describe('GA4 OAuth through the shared callback', () => {
  it('connect sets a ga4 state cookie; the callback stores a GA4 connection, not a GSC one', async () => {
    const { userId } = await seedUserAndSite(client);
    await saveGscCredentials({ clientId: 'cid', clientSecret: 'secret' });
    authUser = { userId };
    const c = await call(connect, { headers: { host: 'analytics.test', 'x-forwarded-proto': 'https' } });
    expect(c.statusCode).toBe(200);
    const state = new URL(c.body.url).searchParams.get('state');
    expect(state.startsWith('ga4.')).toBe(true);
    expect(c.headers['set-cookie']).toContain(`ga4_state=${state}`);

    fakeGoogle();
    const cb = await call(callback, {
      query: { code: 'abc', state },
      headers: { cookie: `ga4_state=${state}`, host: 'analytics.test', 'x-forwarded-proto': 'https' },
    });
    expect(cb.statusCode).toBe(302);
    expect(cb.headers.location).toBe('/settings?tab=integrations&connected=ga4');
    const conn = await ga4.getGa4Connection(userId);
    expect(conn.google_email).toBe('analytics-owner@example.com');
    expect(conn.refresh_token).not.toContain('rt-new'); // encrypted at rest
    expect(client.raw.prepare('SELECT COUNT(*) AS n FROM gsc_connections').get().n).toBe(0);
  });

  it('still handles Search Console states the old way', async () => {
    const { userId } = await seedUserAndSite(client);
    await saveGscCredentials({ clientId: 'cid', clientSecret: 'secret' });
    authUser = { userId };
    fakeGoogle();
    const state = `abcdef.${userId}`;
    const cb = await call(callback, { query: { code: 'abc', state }, headers: { cookie: `gsc_state=${state}`, host: 'a.test' } });
    expect(cb.headers.location).toBe('/settings?tab=integrations&connected=1');
    expect(client.raw.prepare('SELECT COUNT(*) AS n FROM gsc_connections').get().n).toBe(1);
    expect(client.raw.prepare('SELECT COUNT(*) AS n FROM ga4_connections').get().n).toBe(0);
  });

  it('rejects a GA4 state that does not match its cookie', async () => {
    const { userId } = await seedUserAndSite(client);
    authUser = { userId };
    const cb = await call(callback, { query: { code: 'abc', state: `ga4.x.${userId}` }, headers: { cookie: `gsc_state=ga4.x.${userId}` } });
    expect(cb.headers.location).toContain('Invalid%20OAuth%20state');
  });
});

describe('GA4 sync', () => {
  it('backfills all four reports into D1 and marks the link active', async () => {
    const { siteId } = await connectedSite();
    await ga4.linkGa4Property(siteId, '111111', 'example.com');
    const calls = fakeGoogle({ reports: REPORTS });
    const r = await sync.syncGa4Site(siteId, { backfill: true });
    expect(r.error).toBeUndefined();
    expect(r.mode).toBe('backfill');
    expect(r.rows).toEqual({ totals: 2, channels: 4, pages: 2, landing: 1 });
    expect(calls.filter((c) => c.url.includes('/properties/111111:runReport'))).toHaveLength(4);
    expect(client.raw.prepare('SELECT SUM(sessions) AS s FROM ga4_daily WHERE site_id = ?').get(siteId).s).toBe(150);
    expect(client.raw.prepare('SELECT date FROM ga4_daily ORDER BY date DESC').get().date).toBe(day(2));
    const link = await ga4.getGa4Link(siteId);
    expect(link.status).toBe('active');
    expect(link.last_sync_at).not.toBeNull();
  });

  it('replaces rows inside the window instead of leaving stale ones', async () => {
    const { siteId } = await connectedSite();
    await ga4.linkGa4Property(siteId, '111111', 'example.com');
    fakeGoogle({ reports: REPORTS });
    await sync.syncGa4Site(siteId, { backfill: true });
    // GA4 later drops /services for that day (e.g. thresholding)
    fakeGoogle({ reports: { ...REPORTS, 'date,pagePath': [{ d: [ymd(2), '/'], m: [151, 71] }] } });
    const r = await sync.syncGa4Site(siteId);
    expect(r.mode).toBe('incremental');
    const pages = client.raw.prepare('SELECT page_path, pageviews FROM ga4_daily_pages WHERE site_id = ?').all(siteId);
    expect(pages).toEqual([{ page_path: '/', pageviews: 151 }]);
  });

  it('records an API failure on the link without leaking secrets', async () => {
    const { siteId } = await connectedSite();
    await ga4.linkGa4Property(siteId, '111111', 'example.com');
    fakeGoogle({ reports: REPORTS, failReport: 'date,pagePath' });
    const r = await sync.syncGa4Site(siteId, { backfill: true });
    expect(r.error).toContain('Property not found');
    const link = await ga4.getGa4Link(siteId);
    expect(link.status).toBe('error');
    expect(link.last_error).toContain('Property not found');
    expect(link.last_error).not.toContain('shh-secret');
    expect(link.last_error).not.toContain('rt-stored');
  });

  it('errors clearly when the user has no GA4 connection', async () => {
    const { siteId } = await seedUserAndSite(client);
    await ga4.linkGa4Property(siteId, '111111', null);
    const r = await sync.syncGa4Site(siteId);
    expect(r.error).toBe('Google Analytics is not connected');
  });

  it('cron skips fresh sites and needs the cron secret', async () => {
    const { siteId } = await connectedSite();
    await ga4.linkGa4Property(siteId, '111111', 'example.com');
    fakeGoogle({ reports: REPORTS });
    process.env.CRON_SECRET = 'cron-s';
    try {
      expect((await call(cronRoute, { method: 'POST', headers: {} })).statusCode).toBe(401);
      const first = await call(cronRoute, { method: 'POST', headers: { 'x-cron-secret': 'cron-s' } });
      expect(first.body.synced).toBe(1);
      const second = await call(cronRoute, { method: 'POST', headers: { 'x-cron-secret': 'cron-s' } });
      expect(second.body.synced).toBe(0);
      expect(second.body.skipped).toEqual([{ siteId, reason: 'fresh' }]);
    } finally {
      delete process.env.CRON_SECRET;
    }
  });
});

describe('GA4 routes and agent API', () => {
  it('lists properties with the matching one first, links, and schedules a backfill', async () => {
    const { siteId, userId } = await connectedSite();
    authUser = { userId };
    fakeGoogle({ reports: REPORTS });
    const props = await call(propertiesRoute, { query: { id: String(siteId) } });
    expect(props.body.properties[0]).toMatchObject({ id: '111111', name: 'example.com', suggested: true });

    const linked = await call(linkRoute, { method: 'POST', query: { id: String(siteId) }, body: { propertyId: 'properties/111111', propertyName: 'example.com' } });
    expect(linked.statusCode).toBe(200);
    expect(background).toHaveLength(1);
    await background[0]();
    expect(client.raw.prepare('SELECT COUNT(*) AS n FROM ga4_daily').get().n).toBe(2);

    const unlinked = await call(linkRoute, { method: 'DELETE', query: { id: String(siteId) } });
    expect(unlinked.statusCode).toBe(200);
    expect(client.raw.prepare('SELECT COUNT(*) AS n FROM ga4_daily').get().n).toBe(0);
  });

  it('refuses to link without a GA4 connection', async () => {
    const { siteId, userId } = await seedUserAndSite(client);
    authUser = { userId };
    const res = await call(linkRoute, { method: 'POST', query: { id: String(siteId) }, body: { propertyId: '111111' } });
    expect(res.statusCode).toBe(400);
  });

  it('dashboard data and the agent API summarise GA4, including AI-assistant sources', async () => {
    const { siteId, userId } = await connectedSite();
    await ga4.linkGa4Property(siteId, '111111', 'example.com');
    fakeGoogle({ reports: REPORTS });
    await sync.syncGa4Site(siteId, { backfill: true });

    authUser = { userId };
    const dash = await call(dataRoute, { query: { id: String(siteId), period: '7d' } });
    expect(dash.body.linked).toBe(true);
    expect(dash.body.totals).toMatchObject({ sessions: 150, users: 120, pageviews: 370 });
    expect(dash.body.totals.engagement_rate).toBe(60);

    const { token } = await tokens.createAgentToken({ siteId, userId, name: 'seo' });
    const res = await call(agentGa4, { headers: { authorization: `Bearer ${token}` }, query: { days: '7' } });
    expect(res.statusCode).toBe(200);
    const g = res.body.ga4;
    expect(g.property_id).toBe('111111');
    expect(g.channels.map((c) => c.channel)).toEqual(['Organic Search', 'Direct', 'Referral']);
    expect(g.ai_assistants).toEqual({
      sessions: 30,
      by_assistant: [
        { assistant: 'ChatGPT', sessions: 25, key_events: 2 },
        { assistant: 'Perplexity', sessions: 5, key_events: 0 },
      ],
    });
    expect(g.landing_pages[0]).toMatchObject({ path: '/services', sessions: 40, engagement_rate: 75 });
    expect(g.daily).toHaveLength(2);

    const summary = await call(agentSummary, { headers: { authorization: `Bearer ${token}` } });
    expect(summary.body.ga4.linked).toBe(true);
    expect(summary.body.ga4.totals.sessions).toBe(150);
  });

  it('agent summary says GA4 is not linked when it is not', async () => {
    const { siteId, userId } = await seedUserAndSite(client);
    const { token } = await tokens.createAgentToken({ siteId, userId, name: 'seo' });
    const res = await call(agentSummary, { headers: { authorization: `Bearer ${token}` } });
    expect(res.body.ga4).toEqual({ linked: false });
  });
});

describe('GA4 property suggestion per product kind', () => {
  it('matches websites, Cal.com links and Chrome extensions', async () => {
    const { ga4MatchToken } = await import('@/lib/ga4');
    expect(ga4MatchToken({ kind: 'website', domain: 'www.snapdownapp.com' })).toBe('snapdownapp');
    expect(ga4MatchToken({ kind: 'cal_link', domain: 'cal.com/mjunaid/30min' })).toBe('mjunaid');
    expect(ga4MatchToken({ kind: 'chrome_extension', domain: 'chromewebstore.google.com/detail/distract/bbaaefjcbeebkkdidmcgnfkjllclmoba' })).toBe('bbaaefjcbeebkkdidmcgnfkjllclmoba');
    expect(ga4MatchToken({ kind: 'chrome_extension', domain: 'chromewebstore.google.com/detail/tabsnooze' })).toBe('chromewebstore');
  });
});
