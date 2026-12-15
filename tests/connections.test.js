import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb, seedUserAndSite } from './helpers/db';

let client;
vi.mock('@/lib/db', () => ({ getDb: async () => client }));

const { connectionsOverview, unlinkedProperties, ga4DisplayName, sourcesForKind } = await import('@/lib/connections');

const DISTRACT = 'moeigibfnnfbflpaodpmgigndfkkgbjo';

describe('connections overview', () => {
  let userId;
  let web;
  let ext;
  beforeEach(async () => {
    client = createTestDb();
    const seeded = await seedUserAndSite(client, { domain: 'widgetsflow.com' });
    userId = seeded.userId;
    web = seeded.siteId;
    ext = Number((await client.prepare("INSERT INTO sites (user_id, domain, name, kind) VALUES (?, ?, 'Distract', 'extension')").run(userId, `chromewebstore.google.com/detail/distract/${DISTRACT}`)).lastInsertRowid);
    await client.prepare("INSERT INTO app_links (site_id, store, app_ref, app_name, status) VALUES (?, 'chrome_web_store', ?, 'Distract', 'active')").run(ext, DISTRACT);
    await client.prepare("INSERT INTO gsc_site_links (site_id, gsc_property) VALUES (?, 'sc-domain:widgetsflow.com')").run(web);
    await client.prepare("INSERT INTO ga4_site_links (site_id, property_id, property_name) VALUES (?, '563816074', ?)").run(ext, DISTRACT);
  });

  it('knows which sources apply to each kind', () => {
    expect(sourcesForKind('website')).toMatchObject({ tracker: true, gsc: true, ga4: true, bing: true, stores: [] });
    expect(sourcesForKind('extension')).toMatchObject({ tracker: false, gsc: false, ga4: true, bing: false, stores: ['chrome_web_store', 'app_store'] });
    expect(sourcesForKind('ios_app')).toMatchObject({ ga4: false, stores: ['app_store'] });
  });

  it('shows each product against each source, with Chrome property IDs as product names', async () => {
    const out = await connectionsOverview(client, userId);
    const w = out.products.find((p) => p.id === web);
    const d = out.products.find((p) => p.id === ext);
    expect(w.gsc).toMatchObject({ linked: true, label: 'sc-domain:widgetsflow.com' });
    expect(w.ga4).toEqual({ linked: false });
    expect(w.bing).toEqual({ linked: false });
    expect(d.gsc).toBeNull();
    expect(d.ga4).toMatchObject({ linked: true, label: 'Chrome Web Store · Distract' });
    expect(d.stores.map((s) => [s.store_label, s.linked])).toEqual([['Chrome Web Store', true], ['Mac App Store (Safari)', false]]);
    expect(out.missing.map((m) => `${m.product} → ${m.source}`)).toEqual([
      'Distract → Mac App Store (Safari)',
      'widgetsflow.com → Google Analytics',
      'widgetsflow.com → Bing',
      'widgetsflow.com → Tracking snippet',
    ]);
  });

  it('lists properties no product uses', async () => {
    const out = await connectionsOverview(client, userId);
    const u = unlinkedProperties(
      {
        gscProperties: ['sc-domain:widgetsflow.com', 'sc-domain:claimbite.com'],
        ga4Properties: [
          { id: '563816074', name: DISTRACT, account: 'Chrome Web Store developer properties' },
          { id: '537673211', name: 'bbaaefjcbeebkkdidmcgnfkjllclmoba', account: 'Chrome Web Store developer properties' },
          { id: '566920745', name: 'Claimbite', account: 'Widgetsflow' },
        ],
        bingSites: ['https://widgetsflow.com/'],
      },
      out.used,
      out.chrome
    );
    expect(u.gsc).toEqual(['sc-domain:claimbite.com']);
    expect(u.ga4.map((p) => p.name)).toEqual(['Chrome Web Store extension bbaaefjc…', 'Claimbite']);
    expect(u.bing).toEqual(['https://widgetsflow.com/']);
  });

  it('leaves ordinary property names alone', () => {
    expect(ga4DisplayName('widgetsflow.com')).toBe('widgetsflow.com');
    expect(ga4DisplayName(DISTRACT, { [DISTRACT]: 'Distract' })).toBe('Chrome Web Store · Distract');
  });
});

const { matchGscProperty, matchGa4Property } = await import('@/lib/auto-link');

describe('auto-linking new products', () => {
  const gsc = ['sc-domain:widgetsflow.com', 'sc-domain:getclaimbite.com', 'https://blog.example.com/', 'https://example.com/'];

  it('finds the Search Console property for a domain', () => {
    expect(matchGscProperty(gsc, 'getclaimbite.com')).toBe('sc-domain:getclaimbite.com');
    expect(matchGscProperty(gsc, 'www.widgetsflow.com')).toBe('sc-domain:widgetsflow.com');
    expect(matchGscProperty(gsc, 'example.com')).toBe('https://example.com/');
    expect(matchGscProperty(gsc, 'storecleared.com')).toBeNull();
    expect(matchGscProperty(gsc, 'id6833135509')).toBeNull();
  });

  it('finds the Analytics property by name, domain, or Chrome extension ID, only when one matches', () => {
    const props = [
      { id: '1', name: 'Claimbite' },
      { id: '2', name: 'widgetsflow.com' },
      { id: '3', name: DISTRACT },
      { id: '4', name: 'StoreCleared' },
      { id: '5', name: 'storecleared' },
    ];
    expect(matchGa4Property(props, { name: 'Claimbite', domain: 'getclaimbite.com' })?.id).toBe('1');
    expect(matchGa4Property(props, { name: 'Widgetsflow', domain: 'widgetsflow.com' })?.id).toBe('2');
    expect(matchGa4Property(props, { name: 'Distract', kind: 'extension', domain: 'x' }, [DISTRACT])?.id).toBe('3');
    // Two candidates: leave it for a person to pick.
    expect(matchGa4Property(props, { name: 'StoreCleared', domain: 'storecleared.com' })).toBeNull();
    expect(matchGa4Property(props, { name: 'Nothing', domain: 'nothing.io' })).toBeNull();
  });
});

describe('auto-link name matching', () => {
  it('ignores get/try/use prefixes and app suffixes in domains', () => {
    const props = [{ id: '1', name: 'Claimbite' }, { id: '2', name: 'SnapDown' }];
    expect(matchGa4Property(props, { name: 'getclaimbite.com', domain: 'getclaimbite.com' })?.id).toBe('1');
    expect(matchGa4Property(props, { name: 'snapdownapp.com', domain: 'snapdownapp.com' })?.id).toBe('2');
  });
});
