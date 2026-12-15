import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb, seedUserAndSite } from './helpers/db';

let client;
vi.mock('@/lib/db', () => ({ getDb: async () => client }));
vi.mock('@/lib/gsc', async (orig) => ({
  ...(await orig()),
  getUserConnection: async () => ({ refresh_token: 'x' }),
  getDecryptedRefreshToken: () => 'x',
  refreshAccessToken: async () => 'token',
  listGscProperties: async () => [{ siteUrl: 'sc-domain:getclaimbite.com' }, { siteUrl: 'sc-domain:widgetsflow.com' }],
}));
vi.mock('@/lib/ga4', async (orig) => ({
  ...(await orig()),
  getGa4Connection: async () => ({ refresh_token: 'x' }),
  ga4AccessTokenForUser: async () => 'token',
  listGa4Properties: async () => [
    { id: '566920745', name: 'Claimbite', account: 'Widgetsflow' },
    { id: '563816074', name: 'moeigibfnnfbflpaodpmgigndfkkgbjo', account: 'Chrome Web Store developer properties' },
  ],
}));
vi.mock('@/lib/bing', async (orig) => ({ ...(await orig()), getBingApiKey: async () => null }));

const { autoLinkProducts } = await import('@/lib/auto-link');

describe('autoLinkProducts', () => {
  beforeEach(() => {
    client = createTestDb();
  });

  it('links a new website and a new extension to every source that matches', async () => {
    const { userId, siteId } = await seedUserAndSite(client, { domain: 'getclaimbite.com' });
    const ext = Number(
      (await client
        .prepare("INSERT INTO sites (user_id, domain, name, kind) VALUES (?, 'chromewebstore.google.com/detail/distract/moeigibfnnfbflpaodpmgigndfkkgbjo', 'Distract', 'extension')")
        .run(userId)).lastInsertRowid
    );
    const out = await autoLinkProducts(client, userId);
    expect(out.errors).toEqual({});
    expect(await client.prepare('SELECT gsc_property FROM gsc_site_links WHERE site_id = ?').get(siteId)).toEqual({ gsc_property: 'sc-domain:getclaimbite.com' });
    expect(await client.prepare('SELECT property_id FROM ga4_site_links WHERE site_id = ?').get(siteId)).toEqual({ property_id: '566920745' });
    expect(await client.prepare('SELECT property_id FROM ga4_site_links WHERE site_id = ?').get(ext)).toEqual({ property_id: '563816074' });
    expect((await client.prepare("SELECT app_ref FROM app_links WHERE site_id = ? AND store = 'chrome_web_store'").get(ext)).app_ref).toBe('moeigibfnnfbflpaodpmgigndfkkgbjo');
    // A second run changes nothing.
    expect((await autoLinkProducts(client, userId)).linked).toEqual([]);
  });
});
