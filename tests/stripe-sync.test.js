import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb, seedUserAndSite } from './helpers/db';

let client;
vi.mock('@/lib/db', () => ({ getDb: async () => client }));

const { syncStripePayments, syncWindowStart, BACKFILL_DAYS } = await import('@/lib/stripe-sync');
const { sealStripeKey } = await import('@/lib/stripe-key');
const { CRON_ROUTES, routesFor, runCron } = await import('../cron-routes.js');

const KEY = ['rk', 'live', 'FAKE0NOT0A0REAL0KEY0abcd'].join('_');
const NOW = Date.parse('2026-12-11T12:00:00Z');
const NOW_S = NOW / 1000;

function checkout(id, pi, extra = {}) {
  return { id, object: 'checkout.session', payment_intent: pi, payment_status: 'paid', amount_total: 4900, currency: 'usd', metadata: {}, ...extra };
}

describe('sync window', () => {
  it('backfills on the first run and overlaps an hour after that', () => {
    expect(syncWindowStart(null, NOW_S)).toBe(NOW_S - BACKFILL_DAYS * 86400);
    expect(syncWindowStart(NOW_S - 6 * 3600, NOW_S)).toBe(NOW_S - 7 * 3600);
    expect(syncWindowStart(NOW_S - 90 * 86400, NOW_S)).toBe(NOW_S - BACKFILL_DAYS * 86400);
  });
});

describe('Stripe payments → conversions', () => {
  let siteId;
  let calls;
  let pages;

  beforeEach(async () => {
    client = createTestDb();
    ({ siteId } = await seedUserAndSite(client));
    await client.prepare('UPDATE sites SET stripe_secret_key = ? WHERE id = ?').run(sealStripeKey(KEY), siteId);
    await client
      .prepare("INSERT INTO sessions (id, site_id, visitor_id, entry_page, utm_source, referrer_domain) VALUES ('s-1', ?, 'v-1', '/', 'newsletter', 'mail.example')")
      .run(siteId);
    calls = [];
    pages = {
      sessions: [
        { data: [checkout('cs_1', 'pi_1', { metadata: { ts_session_id: 's-1', ts_visitor_id: 'v-1' } }), checkout('cs_2', 'pi_2')], has_more: true },
        { data: [checkout('cs_3', 'pi_3'), checkout('cs_unpaid', 'pi_4', { payment_status: 'unpaid' })], has_more: false },
      ],
      refunds: [{ data: [{ id: 're_1', object: 'refund', payment_intent: 'pi_2', status: 'succeeded' }], has_more: false }],
    };
    vi.stubGlobal('fetch', async (url, init = {}) => {
      const u = new URL(String(url));
      calls.push({ path: u.pathname, query: u.search, auth: new Headers(init.headers || {}).get('authorization') || '' });
      const kind = u.pathname === '/v1/checkout/sessions' ? 'sessions' : u.pathname === '/v1/refunds' ? 'refunds' : null;
      if (!kind) return new Response(JSON.stringify({ error: { message: 'unexpected' } }), { status: 404 });
      const page = u.searchParams.get('starting_after') ? pages[kind][1] : pages[kind][0];
      return new Response(JSON.stringify({ object: 'list', ...page }), { status: 200, headers: { 'content-type': 'application/json' } });
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('reads every page, credits the visit, applies refunds and remembers where it got to', async () => {
    const out = await syncStripePayments({ now: NOW });
    expect(out).toMatchObject({ sites: 1, conversions: 3, refunds: 1 });

    const rows = await client.prepare('SELECT payment_intent_id AS pi, status, utm_source, referrer_domain FROM conversions ORDER BY pi').all();
    expect(rows).toEqual([
      { pi: 'pi_1', status: 'completed', utm_source: 'newsletter', referrer_domain: 'mail.example' },
      { pi: 'pi_2', status: 'refunded', utm_source: null, referrer_domain: null },
      { pi: 'pi_3', status: 'completed', utm_source: null, referrer_domain: null },
    ]);

    // Decrypted key, first-run backfill, paging via starting_after.
    expect(calls[0].auth).toBe(`Bearer ${KEY}`);
    expect(decodeURIComponent(calls[0].query)).toContain(`created[gte]=${NOW_S - BACKFILL_DAYS * 86400}`);
    expect(calls.some((c) => c.query.includes('starting_after=cs_2'))).toBe(true);

    const mark = await client.prepare("SELECT value FROM app_settings WHERE key = ?").get(`stripe_sync_${siteId}`);
    expect(Number(mark.value)).toBe(NOW_S);

    // The next run starts an hour before the last one and adds nothing twice.
    calls = [];
    const again = await syncStripePayments({ now: NOW + 6 * 3600 * 1000 });
    expect(again.conversions).toBe(0);
    expect(decodeURIComponent(calls[0].query)).toContain(`created[gte]=${NOW_S - 3600}`);
    expect((await client.prepare('SELECT COUNT(*) AS n FROM conversions').get()).n).toBe(3);
  });

  it('does not credit a payment to another product’s visit', async () => {
    const other = await client.prepare("INSERT INTO sites (user_id, domain, name) VALUES (1, 'other.test', 'Other')").run();
    await client
      .prepare("INSERT INTO sessions (id, site_id, visitor_id, entry_page, utm_source) VALUES ('s-x', ?, 'v-x', '/', 'theirs')")
      .run(Number(other.lastInsertRowid));
    pages.sessions = [{ data: [checkout('cs_9', 'pi_9', { metadata: { ts_session_id: 's-x', ts_visitor_id: 'v-x' } })], has_more: false }];
    await syncStripePayments({ now: NOW });
    const row = await client.prepare("SELECT session_id, utm_source FROM conversions WHERE payment_intent_id = 'pi_9'").get();
    expect(row).toEqual({ session_id: 's-x', utm_source: null });
  });

  it('keeps the mark when Stripe fails, so the next run retries the same window', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: { message: 'Invalid API Key provided', type: 'invalid_request_error' } }), { status: 401 }));
    const out = await syncStripePayments({ now: NOW });
    expect(out.errors?.[0]?.siteId).toBe(siteId);
    expect(await client.prepare("SELECT value FROM app_settings WHERE key = ?").get(`stripe_sync_${siteId}`)).toBeUndefined();
  });
});

describe('cron routes', () => {
  it('runs Stripe right after Search Console on the 6-hourly schedule', () => {
    expect(routesFor('0 */6 * * *').paths).toEqual(['/api/cron/gsc-sync', '/api/cron/stripe-sync']);
    expect(routesFor('nope').paths).toEqual([]);
    expect(routesFor('odd', { only: '/api/cron/x' })).toEqual({ paths: ['/api/cron/x'], matched: false });
    // Every schedule here must also be a trigger in wrangler.jsonc.example.
    expect(Object.keys(CRON_ROUTES).sort()).toEqual(['0 */6 * * *', '15 4 * * *', '30 17 * * *', '45 5 * * *']);
  });

  it('calls each route in order with the cron secret, and one failure does not stop the next', async () => {
    const seen = [];
    const fetchFn = async (request) => {
      seen.push([new URL(request.url).pathname, request.headers.get('x-cron-secret')]);
      if (seen.length === 1) throw new Error('boom');
      return new Response('{"success":true}');
    };
    const log = { log() {}, error() {} };
    const out = await runCron('0 */6 * * *', { fetchFn, env: { CRON_SECRET: 's3', NEXT_PUBLIC_APP_URL: 'https://a.test' }, log });
    expect(seen).toEqual([['/api/cron/gsc-sync', 's3'], ['/api/cron/stripe-sync', 's3']]);
    expect(out).toEqual([{ path: '/api/cron/gsc-sync', error: 'boom' }, { path: '/api/cron/stripe-sync', status: 200 }]);
  });
});

describe('Stripe query strings', () => {
  it('flattens nested params the way Stripe expects', async () => {
    const { stripeQuery } = await import('@/lib/stripe-sync');
    expect(decodeURIComponent(stripeQuery({ status: 'complete', created: { gte: 5 }, limit: 100, starting_after: undefined }))).toBe(
      'status=complete&created[gte]=5&limit=100'
    );
  });
});
