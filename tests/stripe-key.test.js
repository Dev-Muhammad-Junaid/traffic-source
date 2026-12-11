import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb, seedUserAndSite, mockReqRes } from './helpers/db';

let client;
let authUser = null;
vi.mock('@/lib/db', () => ({ getDb: async () => client }));
vi.mock('@/lib/auth', () => ({ getAuthUser: () => authUser }));

const keys = await import('@/lib/stripe-key');
const { default: siteHandler } = await import('@/pages/api/sites/[id]');
const { default: overviewHandler } = await import('@/pages/api/analytics/[siteId]/overview');

// Made up, and assembled at runtime so no key-shaped string is committed (secret scanners).
const LIVE = ['rk', 'live', 'FAKE0NOT0A0REAL0KEY0StUv'].join('_');

describe('Stripe key helpers', () => {
  it('reads plain and encrypted keys, and masks them', () => {
    const sealed = keys.sealStripeKey(LIVE);
    expect(sealed).not.toContain('rk_live');
    expect(keys.isPlainStripeKey(sealed)).toBe(false);
    expect(keys.openStripeKey(sealed)).toBe(LIVE);
    expect(keys.openStripeKey(LIVE)).toBe(LIVE);
    expect(keys.openStripeKey('not-a-payload')).toBeNull();
    expect(keys.maskStripeKey(sealed)).toBe('••••StUv');
    expect(keys.maskStripeKey(null)).toBeNull();
  });

  it('understands what a settings save means', () => {
    expect(keys.parseStripeKeyInput(undefined)).toEqual({ action: 'keep' });
    expect(keys.parseStripeKeyInput('••••StUv')).toEqual({ action: 'keep' });
    expect(keys.parseStripeKeyInput('')).toEqual({ action: 'clear' });
    expect(keys.parseStripeKeyInput(` ${LIVE} `)).toEqual({ action: 'set', key: LIVE });
    expect(keys.parseStripeKeyInput(['pk', 'live', 'abcdefghij'].join('_')).error).toMatch(/not a Stripe secret key/);
  });
});

describe('Stripe key at rest', () => {
  let siteId;

  beforeEach(async () => {
    client = createTestDb();
    const seeded = await seedUserAndSite(client);
    siteId = seeded.siteId;
    authUser = { userId: seeded.userId };
  });

  const stored = async () => (await client.prepare('SELECT stripe_secret_key AS k FROM sites WHERE id = ?').get(siteId)).k;
  const put = async (body) => {
    const { req, res } = mockReqRes({ method: 'PUT', query: { id: String(siteId) }, body });
    await siteHandler(req, res);
    return res;
  };

  it('saves a new key encrypted and only ever returns it masked', async () => {
    const res = await put({ stripe_secret_key: LIVE });
    expect(res.statusCode).toBe(200);
    expect(res.body.site.stripe_secret_key).toBe('••••StUv');
    const raw = await stored();
    expect(raw).not.toContain('rk_live');
    expect(keys.openStripeKey(raw)).toBe(LIVE);

    const { req, res: getRes } = mockReqRes({ query: { id: String(siteId) } });
    await siteHandler(req, getRes);
    expect(JSON.stringify(getRes.body)).not.toContain(LIVE);
  });

  it('keeps the key when the masked value is saved back, and clears it on empty', async () => {
    await put({ stripe_secret_key: LIVE });
    const before = await stored();
    await put({ stripe_secret_key: '••••StUv', name: 'Renamed' });
    expect(await stored()).toBe(before);
    await put({ name: 'Again' });
    expect(await stored()).toBe(before);
    await put({ stripe_secret_key: '' });
    expect(await stored()).toBeNull();
  });

  it('refuses a value that is not a secret key', async () => {
    const res = await put({ stripe_secret_key: ['pk', 'live', 'publishablekey123'].join('_') });
    expect(res.statusCode).toBe(400);
    expect(await stored()).toBeNull();
  });

  it('upgrades a key saved in plain text the next time the dashboard loads', async () => {
    await client.prepare('UPDATE sites SET stripe_secret_key = ? WHERE id = ?').run(LIVE, siteId);
    const { req, res } = mockReqRes({ query: { siteId: String(siteId), period: '7d' } });
    await overviewHandler(req, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.site.stripe_connected).toBe(true);
    const raw = await stored();
    expect(raw).not.toBe(LIVE);
    expect(keys.openStripeKey(raw)).toBe(LIVE);
    expect(await keys.upgradePlainStripeKeys(client)).toBe(0);
  });

  it('the Stripe sync uses the decrypted key', async () => {
    await put({ stripe_secret_key: LIVE });
    const seen = [];
    vi.resetModules();
    vi.doMock('stripe', () => ({
      default: class {
        static createFetchHttpClient() {
          return {};
        }
        constructor(key) {
          seen.push(key);
          this.checkout = { sessions: { list: async () => ({ data: [] }) } };
          this.refunds = { list: async () => ({ data: [] }) };
        }
      },
    }));
    vi.doMock('@/lib/db', () => ({ getDb: async () => client }));
    const { syncStripePayments } = await import('@/lib/stripe-sync');
    await syncStripePayments();
    expect(seen).toEqual([LIVE]);
    vi.doUnmock('stripe');
  });
});
