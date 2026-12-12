import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb, seedUserAndSite, mockReqRes } from './helpers/db';

let client;
let authUser = null;
vi.mock('@/lib/db', () => ({ getDb: async () => client }));
vi.mock('@/lib/auth', () => ({ getAuthUser: () => authUser }));

const data = await import('@/lib/app-data');
const cws = await import('@/lib/chrome-web-store');
const sync = await import('@/lib/app-sync');
const { appReport, agentApp, combineRatings } = await import('@/lib/app-report');
const { usersSeries } = await import('@/lib/store-series');
const { faviconHost } = await import('@/components/ui/ProductIcon');
const { portfolioSummary } = await import('@/lib/portfolio');
const { default: appRoute } = await import('@/pages/api/sites/[id]/app/index');
const { normalizeSiteKind } = await import('@/lib/site-kinds');

const LISTING = fs.readFileSync(path.resolve(import.meta.dirname, 'fixtures/chrome-listing.html'), 'utf8');
const CHROME_ID = 'moeigibfnnfbflpaodpmgigndfkkgbjo';
const CHROME_URL = `https://chromewebstore.google.com/detail/distract/${CHROME_ID}`;

describe('extension store links', () => {
  it('reads a Chrome extension id from a link or on its own', () => {
    expect(data.parseChromeExtensionId(CHROME_URL)).toBe(CHROME_ID);
    expect(data.parseChromeExtensionId(CHROME_ID.toUpperCase())).toBe(CHROME_ID);
    expect(data.parseChromeExtensionId('chromewebstore.google.com/detail/distract')).toBeNull();
    expect(data.parseChromeExtensionId('apps.apple.com/us/app/distract-feed-blocker/id6818551041')).toBeNull();
  });

  it('knows which stores each kind lists on', () => {
    expect(data.storesForKind('extension')).toEqual(['chrome_web_store', 'app_store']);
    expect(data.storesForKind('ios_app')).toEqual(['app_store']);
    expect(data.storesForKind('website')).toEqual([]);
    expect(data.storeForKind('extension')).toBeNull();
    expect(data.storeForKind('android_app')).toBe('google_play');
  });

  it('links an extension to the store its address points at', () => {
    expect(data.storeRefsFor('extension', CHROME_URL)).toEqual([{ store: 'chrome_web_store', ref: CHROME_ID }]);
    expect(data.storeRefsFor('extension', 'https://apps.apple.com/us/app/distract-feed-blocker/id6818551041')).toEqual([
      { store: 'app_store', ref: '6818551041' },
    ]);
    expect(data.storeRefsFor('extension', 'distract.app')).toEqual([]);
  });

  it('still accepts the old chrome_extension kind', () => {
    expect(normalizeSiteKind('chrome_extension')).toBe('extension');
    expect(normalizeSiteKind('extension')).toBe('extension');
  });
});

describe('Chrome Web Store listing', () => {
  it('reads users, rating, version and icon from a real listing page', () => {
    const l = cws.parseChromeListing(LISTING);
    expect(l).toMatchObject({ name: 'Distract', users: 30, ratingCount: 2, ratingAvg: 5, version: '1.3.0' });
    expect(l.icon).toMatch(/^https:\/\/lh3\.googleusercontent\.com\//);
  });

  it('reads counts the way the store writes them', () => {
    expect(cws.parseCount('30')).toBe(30);
    expect(cws.parseCount('1,234')).toBe(1234);
    expect(cws.parseCount('10,000+')).toBe(10000);
    expect(cws.parseCount('2K')).toBe(2000);
    expect(cws.parseCount('1.5M')).toBe(1500000);
    expect(cws.parseCount('many')).toBeNull();
  });

  it('returns null for a page that is not a listing', () => {
    expect(cws.parseChromeListing('<html><body>Not found</body></html>')).toBeNull();
  });
});

describe('extension sync and Store report', () => {
  let userId;
  let extId;
  let calls;

  beforeEach(async () => {
    client = createTestDb();
    const seeded = await seedUserAndSite(client, { domain: CHROME_URL, kind: 'extension' });
    userId = seeded.userId;
    extId = seeded.siteId;
    authUser = { userId };
    calls = [];
    vi.stubGlobal('fetch', async (url) => {
      calls.push(String(url));
      if (String(url).startsWith('https://chromewebstore.google.com/detail/')) return new Response(LISTING, { status: 200 });
      throw new Error(`unexpected fetch ${url}`);
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('links Chrome from the address, keeps a Safari link added in settings, and syncs each on its own', async () => {
    const put = mockReqRes({ method: 'PUT', query: { id: String(extId) }, body: { store: 'app_store', appRef: 'apps.apple.com/us/app/x/id6818551041' } });
    await appRoute(put.req, put.res);
    expect(put.res.statusCode).toBe(200);
    expect(put.res.body.stores.map((s) => [s.store, s.link?.appRef])).toEqual([
      ['chrome_web_store', CHROME_ID],
      ['app_store', '6818551041'],
    ]);

    const now = new Date('2026-12-12T18:00:00Z');
    const out = await sync.syncAllApps({ now });
    expect(out.chromeWebStore.results[0]).toMatchObject({ siteId: extId, users: 30, rating: 5 });
    expect(calls.filter((u) => u.includes('chromewebstore'))).toHaveLength(1);

    const links = await client.prepare('SELECT store, status, app_name, icon_url, last_error FROM app_links WHERE site_id = ? ORDER BY store').all(extId);
    expect(links[0]).toMatchObject({ store: 'app_store', status: 'error' });
    expect(links[0].last_error).toMatch(/App Store Connect is not connected/);
    expect(links[1]).toMatchObject({ store: 'chrome_web_store', status: 'active', app_name: 'Distract', last_error: null });
    expect(links[1].icon_url).toMatch(/^https:\/\/lh3/);

    const day = await client.prepare("SELECT active_devices, rating_avg, rating_count FROM app_daily WHERE site_id = ? AND store = 'chrome_web_store'").get(extId);
    expect(day).toEqual({ active_devices: 30, rating_avg: 5, rating_count: 2 });
  });

  it('shows growth per store and in total', async () => {
    await client.prepare("INSERT INTO app_links (site_id, store, app_ref) VALUES (?, 'chrome_web_store', ?), (?, 'app_store', '6818551041')").run(extId, CHROME_ID, extId);
    const rows = [
      ['chrome_web_store', '2026-12-01', null, 20, 4.0, 2],
      ['chrome_web_store', '2026-12-05', null, 30, 5.0, 2],
      ['app_store', '2026-12-02', 4, null, null, null],
      ['app_store', '2026-12-04', 6, null, 4.0, 6],
    ];
    for (const [store, date, installs, users, rating, count] of rows) {
      await client
        .prepare('INSERT INTO app_daily (site_id, store, date, installs, active_devices, rating_avg, rating_count) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(extId, store, date, installs ?? 0, users, rating, count);
    }

    const r = await appReport(client, { id: extId, kind: 'extension' }, { from: '2026-12-01', to: '2026-12-07' });
    const chrome = r.stores.find((s) => s.store === 'chrome_web_store');
    const mac = r.stores.find((s) => s.store === 'app_store');
    expect(chrome.activeDevices).toMatchObject({ value: 30, change: 10 });
    expect(mac.totals.installs).toBe(10);
    expect(r.totals.installs).toBe(10);
    expect(r.totals.activeDevices).toMatchObject({ value: 30, change: 10 });
    // 2 Chrome ratings at 5.0 and 6 Mac ratings at 4.0.
    expect(r.totals.rating).toMatchObject({ average: 4.25, count: 8 });

    const agent = await agentApp(client, { id: extId, kind: 'extension' }, { days: 7, now: new Date('2026-12-07T12:00:00Z') });
    expect(agent.stores.map((s) => s.store)).toEqual(['chrome_web_store', 'app_store']);
    expect(agent.stores[0].users).toMatchObject({ value: 30 });
  });

  it('removes a store listing and its numbers', async () => {
    await client.prepare("INSERT INTO app_links (site_id, store, app_ref) VALUES (?, 'app_store', '6818551041')").run(extId);
    await client.prepare("INSERT INTO app_daily (site_id, store, date, installs) VALUES (?, 'app_store', '2026-12-01', 3)").run(extId);
    const del = mockReqRes({ method: 'DELETE', query: { id: String(extId), store: 'app_store' } });
    await appRoute(del.req, del.res);
    expect(del.res.statusCode).toBe(200);
    expect(del.res.body.stores.find((s) => s.store === 'app_store').link).toBeNull();
    expect((await client.prepare("SELECT COUNT(*) AS n FROM app_daily WHERE store = 'app_store'").get()).n).toBe(0);
  });

  it('refuses a store the product kind cannot list on', async () => {
    const put = mockReqRes({ method: 'PUT', query: { id: String(extId) }, body: { store: 'google_play', appRef: 'com.x.y' } });
    await appRoute(put.req, put.res);
    expect(put.res.statusCode).toBe(400);
  });

  it('drops links to stores a product can no longer have after its kind changes', async () => {
    const app = await client.prepare("INSERT INTO sites (user_id, domain, name, kind) VALUES (?, 'id6818551041', 'Mac', 'ios_app')").run(userId);
    const appId = Number(app.lastInsertRowid);
    await sync.autoLinkApps(client, { userId });
    await client.prepare("UPDATE sites SET kind = 'android_app', domain = 'com.x.y' WHERE id = ?").run(appId);
    await sync.autoLinkApps(client, { userId });
    const stores = await client.prepare('SELECT store FROM app_links WHERE site_id = ?').all(appId);
    expect(stores).toEqual([{ store: 'google_play' }]);
  });

  it('puts the store icon on the Products page', async () => {
    await client
      .prepare("INSERT INTO app_links (site_id, store, app_ref, icon_url) VALUES (?, 'chrome_web_store', ?, 'https://lh3.googleusercontent.com/icon')")
      .run(extId, CHROME_ID);
    const web = await client.prepare("INSERT INTO sites (user_id, domain, name) VALUES (?, 'widgetsflow.com', 'Widgetsflow')").run(userId);
    const out = await portfolioSummary(client, userId, { period: '7d', now: new Date('2026-12-12T12:00:00Z') });
    expect(out.products.find((p) => p.id === extId).icon_url).toBe('https://lh3.googleusercontent.com/icon');
    expect(out.products.find((p) => p.id === Number(web.lastInsertRowid)).icon_url).toBeNull();
  });
});

describe('Store tab helpers', () => {
  it('averages ratings across stores by how many each has', () => {
    expect(combineRatings([null, { average: 4.5, count: 10, date: '2026-12-01' }])).toEqual({ average: 4.5, count: 10, date: '2026-12-01' });
    expect(combineRatings([{ average: 5, count: 1, date: 'a' }, { average: 3, count: 3, date: 'b' }])).toEqual({ average: 3.5, count: 4, date: 'b' });
    expect(combineRatings([])).toBeNull();
  });

  it('carries user counts across days with no reading and starts at the first one', () => {
    const out = usersSeries(
      [
        { date: '2026-12-03', active_devices: 10 },
        { date: '2026-12-04', active_devices: null },
        { date: '2026-12-06', active_devices: 14 },
      ],
      { from: '2026-12-01', to: '2026-12-07' }
    );
    expect(out.range.from).toBe('2026-12-03');
    expect(out.data.map((d) => d.users)).toEqual([10, 10, 10, 14, 14]);
    expect(usersSeries([], { from: 'a', to: 'b' }).data).toEqual([]);
  });

  it('takes the favicon host from a product address', () => {
    expect(faviconHost('widgetsflow.com')).toBe('widgetsflow.com');
    expect(faviconHost('https://cal.com/mjunaid')).toBe('cal.com');
    expect(faviconHost('id6818551041')).toBeNull();
    expect(faviconHost('com.example.app')).toBe('com.example.app');
  });
});

describe('extension tracker', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete globalThis.chrome;
  });

  it('sends page views and events with one visitor and session', async () => {
    const stored = {};
    globalThis.chrome = {
      storage: { local: { get: async (k) => ({ [k]: stored[k] }), set: async (v) => Object.assign(stored, v) } },
    };
    const sent = [];
    vi.stubGlobal('fetch', async (url, init) => {
      sent.push({ url, body: JSON.parse(init.body) });
      return new Response(null, { status: 200 });
    });
    const { createTracker } = await import('../public/extension-tracker.js');
    const ts = createTracker({ siteId: 7, endpoint: 'https://analytics.example.com/' });
    await ts.pageview('/popup');
    await ts.track('block_added', { site: 'youtube' });
    await ts.track('   ');

    expect(sent).toHaveLength(2);
    expect(sent[0].url).toBe('https://analytics.example.com/api/collect');
    expect(sent[0].body).toMatchObject({ site_id: 7, type: 'pageview', pathname: '/popup', hostname: 'extension' });
    expect(sent[1].body).toMatchObject({ type: 'event', event_name: 'block_added', event_props: '{"site":"youtube"}' });
    expect(sent[1].body.visitor_id).toBe(sent[0].body.visitor_id);
    expect(sent[1].body.session_id).toBe(sent[0].body.session_id);
    expect(stored.ts_vid).toBe(sent[0].body.visitor_id);
  });

  it('never throws when the dashboard is unreachable', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('offline');
    });
    const { createTracker } = await import('../public/extension-tracker.js');
    await expect(createTracker({ siteId: 1, endpoint: 'https://x.test' }).pageview()).resolves.toBeUndefined();
  });
});
