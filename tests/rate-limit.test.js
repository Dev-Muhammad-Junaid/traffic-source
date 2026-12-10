import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb, seedUserAndSite } from './helpers/db';

let client;
vi.mock('@/lib/db', () => ({ getDb: async () => client }));
vi.mock('@opennextjs/cloudflare', () => ({
  getCloudflareContext: () => {
    throw new Error('not in a worker');
  },
}));

const rl = await import('@/lib/rate-limit');
const ga4 = await import('@/lib/ga4');
const ga4Sync = await import('@/lib/ga4-sync');
const gscSync = await import('@/lib/gsc-sync');
const { saveGscCredentials, saveUserConnection, linkSiteProperty } = await import('@/lib/gsc');
const { encrypt } = await import('@/lib/crypto');
const { bingGet } = await import('@/lib/bing');

const noSleep = vi.fn(async () => {});
const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

function replies(...responses) {
  const queue = [...responses];
  globalThis.fetch = vi.fn(async () => {
    const next = queue.length > 1 ? queue.shift() : queue[0];
    if (next instanceof Error) throw next;
    return typeof next === 'function' ? next() : next.clone();
  });
  return globalThis.fetch;
}

beforeEach(() => {
  client = createTestDb();
  noSleep.mockClear();
});
afterEach(() => vi.restoreAllMocks());

describe('helpers', () => {
  it('parses Retry-After seconds and HTTP dates', () => {
    expect(rl.parseRetryAfter('30')).toBe(30000);
    const now = Date.parse('2026-12-10T00:00:00Z');
    expect(rl.parseRetryAfter('Thu, 10 Dec 2026 00:01:00 GMT', now)).toBe(60000);
    expect(rl.parseRetryAfter('')).toBeNull();
    expect(rl.parseRetryAfter('soon')).toBeNull();
  });

  it('backs off exponentially with jitter and a cap', () => {
    const fixed = () => 1; // max jitter
    expect(rl.backoffDelay(0, { random: fixed })).toBe(500);
    expect(rl.backoffDelay(3, { random: fixed })).toBe(4000);
    expect(rl.backoffDelay(10, { random: fixed })).toBe(8000);
    expect(rl.backoffDelay(0, { random: () => 0 })).toBe(250);
  });
});

describe('fetchWithLimits', () => {
  it('returns a good response and counts the call', async () => {
    replies(json({ ok: true }));
    const res = await rl.fetchWithLimits('gsc', 'https://x.test', {}, { sleep: noSleep });
    expect(res.status).toBe(200);
    const state = await rl.getProviderState('gsc');
    expect(state.calls).toBe(1);
    expect(state.remaining).toBe(state.daily_cap - 1);
  });

  it('retries a 503 with backoff and then succeeds', async () => {
    const f = replies(json({}, 503), json({ ok: true }));
    const res = await rl.fetchWithLimits('ga4', 'https://x.test', {}, { sleep: noSleep, random: () => 0 });
    expect(res.status).toBe(200);
    expect(f).toHaveBeenCalledTimes(2);
    expect(noSleep).toHaveBeenCalledWith(250);
  });

  it('retries a network error, then gives up with a readable message', async () => {
    replies(new TypeError('fetch failed'));
    await expect(rl.fetchWithLimits('gsc', 'https://x.test', {}, { sleep: noSleep, retries: 2 })).rejects.toThrow(
      'Google Search Console request failed: fetch failed'
    );
    expect(globalThis.fetch).toHaveBeenCalledTimes(3);
  });

  it('waits out a short Retry-After on 429 and succeeds', async () => {
    replies(json({}, 429, { 'retry-after': '2' }), json({ ok: true }));
    const res = await rl.fetchWithLimits('gsc', 'https://x.test', {}, { sleep: noSleep });
    expect(res.status).toBe(200);
    expect(noSleep).toHaveBeenCalledWith(2000);
  });

  it('a long Retry-After sets a cooldown, throws RateLimitError, and later calls skip the API', async () => {
    const f = replies(json({ error: { status: 'RESOURCE_EXHAUSTED' } }, 429, { 'retry-after': '3600' }));
    const err = await rl.fetchWithLimits('ga4', 'https://x.test', {}, { sleep: noSleep }).catch((e) => e);
    expect(rl.isRateLimitError(err)).toBe(true);
    expect(err.provider).toBe('ga4');
    expect(f).toHaveBeenCalledTimes(1);
    const state = await rl.getProviderState('ga4');
    expect(state.cooldown_until).not.toBeNull();

    const again = await rl.fetchWithLimits('ga4', 'https://x.test', {}, { sleep: noSleep }).catch((e) => e);
    expect(rl.isRateLimitError(again)).toBe(true);
    expect(again.message).toContain('Paused until');
    expect(f).toHaveBeenCalledTimes(1); // no second call to Google

    await rl.clearCooldown('ga4');
    replies(json({ ok: true }));
    expect((await rl.fetchWithLimits('ga4', 'https://x.test', {}, { sleep: noSleep })).status).toBe(200);
  });

  it('treats a 403 quota body as a rate limit but a plain 403 as a normal error', async () => {
    replies(json({ error: { errors: [{ reason: 'userRateLimitExceeded' }] } }, 403));
    const err = await rl.fetchWithLimits('gsc', 'https://x.test', {}, { sleep: noSleep, retries: 0 }).catch((e) => e);
    expect(rl.isRateLimitError(err)).toBe(true);
    await rl.clearCooldown('gsc');
    replies(json({ error: { message: 'User does not have sufficient permission' } }, 403));
    const res = await rl.fetchWithLimits('gsc', 'https://x.test', {}, { sleep: noSleep });
    expect(res.status).toBe(403);
  });

  it('stops at the daily budget without calling the API', async () => {
    const today = new Date().toISOString().slice(0, 10);
    client.raw.prepare("INSERT INTO provider_limits (provider, day, calls) VALUES ('bing', ?, 500)").run(today);
    const f = replies(json({ ok: true }));
    const err = await rl.fetchWithLimits('bing', 'https://x.test', {}, { sleep: noSleep }).catch((e) => e);
    expect(err.message).toContain('daily budget');
    expect(f).not.toHaveBeenCalled();
  });

  it('a new UTC day resets the counter', async () => {
    client.raw.prepare("INSERT INTO provider_limits (provider, day, calls) VALUES ('gsc', '2000-01-01', 99999)").run();
    replies(json({ ok: true }));
    await rl.fetchWithLimits('gsc', 'https://x.test', {}, { sleep: noSleep });
    expect((await rl.getProviderState('gsc')).calls).toBe(1);
  });
});

describe('syncs stop cleanly on rate limits', () => {
  async function ga4Sites(n) {
    const { userId, siteId } = await seedUserAndSite(client, { domain: 's0.test' });
    await saveGscCredentials({ clientId: 'cid', clientSecret: 'sec' });
    client.raw.prepare('INSERT INTO ga4_connections (user_id, refresh_token) VALUES (?, ?)').run(userId, encrypt('rt'));
    const ids = [siteId];
    for (let i = 1; i < n; i++) {
      ids.push(Number(client.raw.prepare('INSERT INTO sites (user_id, domain, name) VALUES (?, ?, ?)').run(userId, `s${i}.test`, `s${i}`).lastInsertRowid));
    }
    for (const id of ids) await ga4.linkGa4Property(id, String(100000 + id), null);
    return ids;
  }

  it('GA4: one 429 pauses the run, records the reason, and leaves the other sites untouched', async () => {
    const ids = await ga4Sites(3);
    let reports = 0;
    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('oauth2')) return json({ access_token: 'at' });
      reports++;
      return json({ error: { status: 'RESOURCE_EXHAUSTED' } }, 429, { 'retry-after': '3600' });
    });
    const r = await ga4Sync.syncAllGa4({ force: true });
    expect(r.stopped).toBe('rate_limited');
    expect(r.synced).toBe(1);
    expect(reports).toBe(1);
    const first = await ga4.getGa4Link(ids[0]);
    expect(first.status).toBe('error');
    expect(first.last_error).toContain('rate limit');
    expect((await ga4.getGa4Link(ids[1])).status).toBe('active');
  });

  it('Search Console: a quota error stops the cron after the first site', async () => {
    const a = await seedUserAndSite(client, { domain: 'a.test' });
    await saveGscCredentials({ clientId: 'cid', clientSecret: 'sec' });
    await saveUserConnection({ userId: a.userId, refreshToken: 'rt', googleEmail: 'x@y' });
    const b = Number(client.raw.prepare("INSERT INTO sites (user_id, domain, name) VALUES (?, 'b.test', 'b')").run(a.userId).lastInsertRowid);
    await linkSiteProperty(a.siteId, 'sc-domain:a.test');
    await linkSiteProperty(b, 'sc-domain:b.test');
    let queries = 0;
    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('oauth2')) return json({ access_token: 'at' });
      queries++;
      return json({ error: { message: 'Quota exceeded for quota metric' } }, 429, { 'retry-after': '900' });
    });
    const r = await gscSync.syncAllConnections({ force: true });
    expect(r.stopped).toBe('rate_limited');
    expect(queries).toBe(1);
    expect((await rl.getProviderState('gsc')).cooldown_until).not.toBeNull();
  });

  it('Bing: ThrottleIP sets a cooldown and the next call fails fast without a request', async () => {
    await saveGscCredentials({ clientId: 'x', clientSecret: 'y' });
    client.raw.prepare("INSERT INTO app_settings (key, value) VALUES ('bing_api_key', ?)").run(encrypt('k'));
    const f = replies(json({ ErrorCode: 17, Message: 'ERROR!!! ThrottleIP' }, 400));
    await expect(bingGet('GetUserSites')).rejects.toThrow(/ThrottleIP/);
    expect(f).toHaveBeenCalledTimes(1);
    await expect(bingGet('GetUserSites')).rejects.toThrow(/ThrottleIP/);
    expect(f).toHaveBeenCalledTimes(1);
    // A key check from Settings still goes through during the cooldown.
    replies(json({ d: [] }));
    await expect(bingGet('GetUserSites', { apikey: 'new-key' })).resolves.toEqual([]);
  });
});
