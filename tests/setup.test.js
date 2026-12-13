import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb, seedUserAndSite } from './helpers/db';

let client;
vi.mock('@/lib/db', () => ({ getDb: async () => client }));

const { setupChecklist, findSnippet, checkInstall } = await import('@/lib/setup');
const { displayAddress } = await import('@/lib/site-kinds');

const APP = 'https://analytics.widgetsflow.com';

describe('finding the snippet on a page', () => {
  it('finds the script tag with this product id', () => {
    const html = `<head><script defer src="${APP}/t.js" data-site="7"></script></head>`;
    expect(findSnippet(html, { siteId: 7, appHost: APP })).toMatchObject({ found: true, siteMatches: true });
  });

  it('finds a loader that sets data-site in JavaScript, as widgetsflow.com does', () => {
    const html = `<script>var ts=document.createElement('script');ts.src='${APP}/t.js';ts.setAttribute('data-site', '1');</script>`;
    expect(findSnippet(html, { siteId: 1, appHost: APP })).toMatchObject({ found: true, siteMatches: true });
  });

  it('notices a snippet copied from another product', () => {
    const html = `<script defer src="${APP}/t.js" data-site="3"></script>`;
    expect(findSnippet(html, { siteId: 7, appHost: APP })).toMatchObject({ found: true, siteMatches: false, siteIds: [3] });
  });

  it('reports a page without the snippet', () => {
    expect(findSnippet('<html><body>hi</body></html>', { siteId: 7, appHost: APP })).toEqual({ found: false });
  });
});

describe('install check', () => {
  const site = { id: 7, domain: 'example.com' };
  const page = (html, status = 200) => async () => new Response(html, { status });

  it('says when the snippet is found', async () => {
    const out = await checkInstall(site, { appUrl: APP, fetchImpl: page(`<script src="${APP}/t.js" data-site="7"></script>`) });
    expect(out).toMatchObject({ ok: true, reason: 'found', url: 'https://example.com/' });
  });

  it('explains each way it can fail', async () => {
    expect((await checkInstall(site, { appUrl: APP, fetchImpl: page('<p>no</p>') })).reason).toBe('not_found');
    expect((await checkInstall(site, { appUrl: APP, fetchImpl: page(`<script src="${APP}/t.js" data-site="2"></script>`) })).reason).toBe('wrong_site');
    expect((await checkInstall(site, { appUrl: APP, fetchImpl: page('', 503) })).reason).toBe('http_error');
    const down = async () => {
      throw new Error('ENOTFOUND');
    };
    expect((await checkInstall(site, { appUrl: APP, fetchImpl: down })).reason).toBe('unreachable');
    expect((await checkInstall({ id: 1, domain: 'id6833135509' }, { appUrl: APP })).reason).toBe('no_domain');
  });
});

describe('setup checklist', () => {
  let userId;
  beforeEach(() => {
    client = createTestDb();
  });

  async function product(domain, kind) {
    const s = await seedUserAndSite(client, { domain, kind });
    userId = s.userId;
    return client.prepare('SELECT * FROM sites WHERE id = ?').get(s.siteId);
  }

  it('walks a new website from the snippet to the optional integrations', async () => {
    const site = await product('example.com');
    let out = await setupChecklist(client, site);
    expect(out.steps.map((s) => s.key)).toEqual(['snippet', 'gsc', 'bing', 'ga4', 'stripe']);
    expect(out).toMatchObject({ complete: false, done: 0, next: { key: 'snippet' } });

    await client.prepare("INSERT INTO sessions (id, site_id, visitor_id, entry_page) VALUES ('s1', ?, 'v1', '/')").run(site.id);
    await client.prepare("INSERT INTO page_views (site_id, session_id, visitor_id, pathname) VALUES (?, 's1', 'v1', '/')").run(site.id);
    await client.prepare("INSERT INTO gsc_site_links (site_id, gsc_property) VALUES (?, 'sc-domain:example.com')").run(site.id);
    out = await setupChecklist(client, site);
    expect(out).toMatchObject({ complete: true, done: 2, next: null });
    expect(out.steps.find((s) => s.key === 'gsc').status).toBe('done');
    expect(out.steps.find((s) => s.key === 'bing').status).toBe('optional');
  });

  it('waits for the first Cal.com webhook after the link exists', async () => {
    const site = await product('cal.com/jd/30min', 'cal_link');
    await client.prepare("INSERT INTO cal_links (site_id, slug, target_url, webhook_secret) VALUES (?, 'jd', 'https://cal.com/jd/30min', 'x')").run(site.id);
    const out = await setupChecklist(client, site);
    expect(out.steps.find((s) => s.key === 'cal_link').status).toBe('done');
    expect(out.steps.find((s) => s.key === 'cal_webhook').status).toBe('waiting');
    expect(out.complete).toBe(false);
  });

  it('counts an extension as set up once one store has synced', async () => {
    const site = await product('chromewebstore.google.com/detail/x/moeigibfnnfbflpaodpmgigndfkkgbjo', 'extension');
    let out = await setupChecklist(client, site);
    expect(out.next.key).toBe('store');
    await client
      .prepare("INSERT INTO app_links (site_id, store, app_ref, status, last_sync_at) VALUES (?, 'chrome_web_store', 'moeigibfnnfbflpaodpmgigndfkkgbjo', 'active', datetime('now'))")
      .run(site.id);
    out = await setupChecklist(client, site);
    expect(out.complete).toBe(true);
    expect(out.steps.find((s) => s.key === 'mac').status).toBe('optional');
  });

  it('starts an iOS app at connecting App Store Connect', async () => {
    const site = await product('id6833135509', 'ios_app');
    const out = await setupChecklist(client, site);
    expect(out.steps.map((s) => [s.key, s.status])).toEqual([
      ['store_account', 'todo'],
      ['store_app', 'todo'],
      ['store_sync', 'todo'],
    ]);
    expect(out.next.href).toBe('/settings?tab=integrations');
    expect(userId).toBeTruthy();
  });
});

describe('product address', () => {
  it('shortens store links and keeps plain domains', () => {
    expect(displayAddress('https://chromewebstore.google.com/detail/distract/moeigibfnnfbflpaodpmgigndfkkgbjo')).toBe('Chrome Web Store · distract');
    expect(displayAddress('chromewebstore.google.com/detail/moeigibfnnfbflpaodpmgigndfkkgbjo')).toBe('Chrome Web Store · moeigibf…');
    expect(displayAddress('https://apps.apple.com/us/app/distract-feed-blocker/id6818551041')).toBe('App Store · distract-feed-blocker');
    expect(displayAddress('https://apps.apple.com/app/id6833135509')).toBe('App Store · id 6833135509');
    expect(displayAddress('id6833135509')).toBe('App Store · id 6833135509');
    expect(displayAddress('play.google.com/store/apps/details?id=com.x.y')).toBe('Google Play · com.x.y');
    expect(displayAddress('https://www.widgetsflow.com/')).toBe('widgetsflow.com');
    expect(displayAddress('cal.com/mjunaid')).toBe('cal.com/mjunaid');
    expect(displayAddress('com.example.app')).toBe('com.example.app');
  });

  it('lists both stores for an extension on Chrome and Safari', () => {
    const cws = 'chromewebstore.google.com/detail/distract/moeigibfnnfbflpaodpmgigndfkkgbjo';
    expect(displayAddress(cws, { kind: 'extension', stores: ['app_store', 'chrome_web_store'] })).toBe('Chrome + Safari · distract');
    expect(displayAddress(cws, { kind: 'extension', stores: ['chrome_web_store'] })).toBe('Chrome Web Store · distract');
    expect(displayAddress('apps.apple.com/app/id6833135509', { kind: 'ios_app', stores: ['app_store'] })).toBe('App Store · id 6833135509');
  });
});

describe('Products page status for products without visits', () => {
  beforeEach(() => {
    client = createTestDb();
  });

  it('shows store numbers for a set-up extension, and the next step for one that is not', async () => {
    const { portfolioSummary } = await import('@/lib/portfolio');
    const { userId, siteId } = await seedUserAndSite(client, { domain: 'chromewebstore.google.com/detail/x/moeigibfnnfbflpaodpmgigndfkkgbjo', kind: 'extension' });
    await client
      .prepare("INSERT INTO app_links (site_id, store, app_ref, status, last_sync_at) VALUES (?, 'chrome_web_store', 'moeigibfnnfbflpaodpmgigndfkkgbjo', 'active', datetime('now'))")
      .run(siteId);
    await client
      .prepare("INSERT INTO app_daily (site_id, store, date, active_devices, rating_avg, rating_count) VALUES (?, 'chrome_web_store', '2026-12-12', 31, 5, 2)")
      .run(siteId);
    const cal = await client.prepare("INSERT INTO sites (user_id, domain, name, kind) VALUES (?, 'cal.com/jd', 'Cal', 'cal_link')").run(userId);
    await client.prepare("INSERT INTO cal_links (site_id, slug, target_url, webhook_secret) VALUES (?, 'jd', 'https://cal.com/jd', 'x')").run(cal.lastInsertRowid);

    const out = await portfolioSummary(client, userId, { period: '30d', now: new Date('2026-12-13T12:00:00Z') });
    const ext = out.products.find((p) => p.id === siteId);
    expect(ext.setup).toMatchObject({ complete: true, next: null });
    expect(ext.store).toMatchObject({ has_data: true, users: 31, rating: { average: 5, count: 2 } });

    const c = out.products.find((p) => p.id === Number(cal.lastInsertRowid));
    expect(c.setup).toMatchObject({ complete: false, next: { title: 'Connect the Cal.com webhook', status: 'waiting' } });
    expect(c.bookings).toBe(0);
  });
});
