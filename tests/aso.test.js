import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb, seedUserAndSite, mockReqRes } from './helpers/db';

let client;
let authUser = null;
vi.mock('@/lib/db', () => ({ getDb: async () => client }));
vi.mock('@/lib/auth', () => ({ getAuthUser: () => authUser }));

const aso = await import('@/lib/aso');
const { default: asoRoute } = await import('@/pages/api/sites/[id]/aso');

function searchPage(items) {
  const data = {
    data: [
      {
        data: {
          shelves: [
            {
              impressionMetrics: { fields: { id: 'search-results' } },
              items: items.map(([id, title, subtitle, resultType = 'content']) => ({
                resultType,
                $kind: 'AppSearchResult',
                lockup: { $kind: 'MixedMediaLockup', title, adamId: id, subtitle, rating: 4.56, ratingCount: '1.2K' },
              })),
            },
          ],
        },
      },
    ],
  };
  return `<html><script type="application/json" id="serialized-server-data">${JSON.stringify(data)}</script></html>`;
}

describe('App Store search page', () => {
  it('reads results in order, flags ads and finds the organic rank', () => {
    const html = searchPage([
      ['111', 'Sponsored App', 'Ad', 'ad'],
      ['222', 'Passport Tracker', 'Expiry alerts'],
      ['333', 'Evervalid: Passport Expiry', 'Visa & ID reminders'],
    ]);
    const results = aso.parseSearchPage(html);
    expect(results.map((r) => r.id)).toEqual(['111', '222', '333']);
    expect(results[0].ad).toBe(true);
    expect(results[1]).toMatchObject({ name: 'Passport Tracker', subtitle: 'Expiry alerts', rating: 4.6, rating_count: '1.2K' });
    expect(aso.rankIn(results, '333')).toBe(2);
    expect(aso.rankIn(results, '999')).toBe(null);
  });

  it('returns null when the page has no readable data, and [] when there are no results', () => {
    expect(aso.parseSearchPage('<html>nothing</html>')).toBe(null);
    expect(aso.parseSearchPage('<script id="serialized-server-data">{"data":[]}</script>')).toEqual([]);
  });
});

describe('keywords, countries and schedule', () => {
  it('cleans keywords and drops duplicates', () => {
    expect(aso.parseKeywords('Passport Expiry!, passport expiry\nVisa  reminder;x')).toEqual(['passport expiry', 'visa reminder']);
  });

  it('starts countries from top download countries, then fills to ten', () => {
    const c = aso.defaultCountries(['IN', 'DK', 'in']);
    expect(c.slice(0, 3)).toEqual(['in', 'dk', 'us']);
    expect(c).toHaveLength(10);
    expect(aso.parseCountries('us, GB, usa, x, fr')).toEqual(['us', 'gb', 'fr']);
  });

  it('reads the first country daily and every other country once a week', () => {
    const countries = ['us', 'gb', 'ca', 'au', 'in', 'ae', 'sa', 'de', 'fr', 'sg'];
    const seen = new Map(countries.map((c) => [c, 0]));
    for (let i = 0; i < 7; i++) {
      const date = new Date(Date.UTC(2026, 11, 14 + i)).toISOString().slice(0, 10);
      const due = aso.dueCountries(countries, date);
      expect(due[0]).toBe('us');
      for (const c of due) seen.set(c, seen.get(c) + 1);
    }
    expect(seen.get('us')).toBe(7);
    for (const c of countries.slice(1)) expect(seen.get(c)).toBe(1);
  });

  it('targets iPhone apps and the Mac App Store version of extensions', () => {
    expect(aso.asoTarget({ kind: 'ios_app', name: 'E' }, [{ store: 'app_store', app_ref: '6833135509' }])).toMatchObject({ app_id: '6833135509', platform: 'iphone' });
    expect(aso.asoTarget({ kind: 'extension', name: 'D' }, [{ store: 'chrome_web_store', app_ref: 'abc' }, { store: 'app_store', app_ref: '6818551041' }])).toMatchObject({ platform: 'mac' });
    expect(aso.asoTarget({ kind: 'website' }, [{ store: 'app_store', app_ref: '1' }])).toBe(null);
  });
});

describe('listing analysis', () => {
  const listing = { name: 'Evervalid: Passport Expiry', subtitle: 'Visa & ID reminders', keywords: 'passport, renewal,tracker,tracker,app' };

  it('finds wasted characters and repeated words', () => {
    const a = aso.analyzeListing(listing, []);
    const kinds = a.issues.map((i) => i.kind);
    expect(kinds).toEqual(expect.arrayContaining(['spaces', 'repeat', 'twice', 'stop', 'room']));
    expect(a.issues.find((i) => i.kind === 'repeat').words).toEqual(['passport']);
    expect(a.lengths).toEqual({ name: 26, subtitle: 19, keywords: 37 });
  });

  it('marks a keyword covered only when each word is somewhere in the listing', () => {
    const a = aso.analyzeListing(listing, [{ keyword: 'passport renewal' }, { keyword: 'document expiry tracker' }, { keyword: 'visa reminder' }]);
    expect(a.coverage).toEqual([
      { keyword: 'passport renewal', covered: true, missing: [], in_name: true },
      { keyword: 'document expiry tracker', covered: false, missing: ['document'], in_name: true },
      { keyword: 'visa reminder', covered: true, missing: [], in_name: false },
    ]);
  });

  it('merges App Store Connect app info and version localizations, preferring the live ones', () => {
    const infos = {
      data: [
        { id: 'i2', attributes: { state: 'PREPARE_FOR_SUBMISSION' }, relationships: { appInfoLocalizations: { data: [{ id: 'l2' }] } } },
        { id: 'i1', attributes: { state: 'READY_FOR_DISTRIBUTION' }, relationships: { appInfoLocalizations: { data: [{ id: 'l1' }] } } },
      ],
      included: [
        { id: 'l1', attributes: { locale: 'en-US', name: 'Live name', subtitle: 'Live sub' } },
        { id: 'l2', attributes: { locale: 'en-US', name: 'Draft name', subtitle: 'Draft sub' } },
      ],
    };
    const versions = {
      data: [{ id: 'v1', attributes: { versionString: '1.0.1', appStoreState: 'READY_FOR_SALE' }, relationships: { appStoreVersionLocalizations: { data: [{ id: 'vl1' }] } } }],
      included: [{ id: 'vl1', attributes: { locale: 'en-US', keywords: 'visa,id', promotionalText: 'Hi' } }],
    };
    expect(aso.mergeListing(infos, versions)).toEqual([
      { locale: 'en-US', name: 'Live name', subtitle: 'Live sub', keywords: 'visa,id', promotional_text: 'Hi', version: '1.0.1', state: 'READY_FOR_SALE' },
    ]);
  });

  it('suggests terms two or more ranking apps use that are not tracked', () => {
    const tops = [
      [
        { id: '1', name: 'ExpiryMate: Passport, Visa, ID', subtitle: 'Document expiry alerts' },
        { id: '2', name: 'Document Expiry', subtitle: 'Visa reminder' },
        { id: '9', name: 'Evervalid', subtitle: 'Document expiry' },
      ],
      [{ id: '1', name: 'ExpiryMate: Passport, Visa, ID', subtitle: 'Document expiry alerts' }],
    ];
    const ideas = aso.keywordIdeas(tops, { tracked: ['visa'], ownText: 'Evervalid passport', ownIds: ['9'] });
    const terms = ideas.map((i) => i.term);
    expect(terms).toContain('document expiry');
    expect(terms).not.toContain('visa');
    expect(ideas.find((i) => i.term === 'document expiry').apps).toBe(2);
  });

  it('raises alerts for a drop of 3 or more or falling out of the top 12', () => {
    const alerts = aso.rankAlerts([
      { keyword: 'a', ranks: { us: { date: '2026-12-17', web_rank: 9, web_rank_prev: 4 }, gb: { date: '2026-12-17', web_rank: 5, web_rank_prev: 4 } } },
      { keyword: 'b', ranks: { us: { date: '2026-12-17', web_rank: null, web_rank_prev: 11 } } },
    ]);
    expect(alerts.map((a) => a.text)).toEqual(['"a" (US) fell from #4 to #9.', '"b" (US) fell out of the top 12 (was #11).']);
  });
});

describe('ASO API', () => {
  let seeded;
  beforeEach(async () => {
    client = createTestDb();
    seeded = await seedUserAndSite(client, { domain: 'apps.apple.com/app/id6833135509', kind: 'ios_app' });
    authUser = { userId: seeded.userId };
    await client.prepare("INSERT INTO app_links (site_id, store, app_ref, app_name) VALUES (?, 'app_store', '6833135509', 'Evervalid')").run(seeded.siteId);
    await client.prepare("INSERT INTO app_daily_countries (site_id, store, date, country, installs) VALUES (?, 'app_store', '2026-12-01', 'AE', 5)").run(seeded.siteId);
  });

  async function call(opts) {
    const { req, res } = mockReqRes({ ...opts, query: { id: String(seeded.siteId) } });
    await asoRoute(req, res);
    return res;
  }

  it('adds keywords, saves deeper ranks and reports them with country defaults', async () => {
    let res = await call({ method: 'POST', body: { action: 'add', keywords: 'passport expiry, visa reminder' } });
    expect(res.body).toMatchObject({ ok: true, added: 2 });
    res = await call({ method: 'GET' });
    expect(res.body.countries[0]).toBe('ae');
    expect(res.body.countries).toHaveLength(10);
    const k = res.body.keywords[0];
    res = await call({ method: 'POST', body: { action: 'deep', country: 'ae', ranks: [{ keyword_id: k.id, rank: 17, total: 120 }, { keyword_id: 99999, rank: 1 }] } });
    expect(res.body.saved).toBe(1);
    res = await call({ method: 'GET' });
    expect(res.body.keywords[0].ranks.ae).toMatchObject({ api_rank: 17, api_total: 120 });
    expect(res.body.summary).toMatchObject({ tracked: 2, country: 'ae' });
  });

  it('rejects bad countries and products without an App Store link', async () => {
    let res = await call({ method: 'POST', body: { action: 'countries', countries: 'usa, 1' } });
    expect(res.statusCode).toBe(400);
    await client.prepare('DELETE FROM app_links WHERE site_id = ?').run(seeded.siteId);
    res = await call({ method: 'POST', body: { action: 'add', keywords: 'x y' } });
    expect(res.statusCode).toBe(400);
  });

  it('stores web ranks from a store search', async () => {
    await call({ method: 'POST', body: { action: 'add', keywords: 'passport expiry' } });
    const html = searchPage([
      ['222', 'Passport Tracker', 'Expiry alerts'],
      ['6833135509', 'Evervalid: Passport Expiry', 'Visa & ID reminders'],
    ]);
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(html, { status: 200 }));
    try {
      const res = await call({ method: 'POST', body: { action: 'check' } });
      expect(res.body).toMatchObject({ ok: true, checked: 1 });
      const report = (await call({ method: 'GET' })).body;
      expect(report.keywords[0].ranks.ae).toMatchObject({ web_rank: 2 });
      expect(report.keywords[0].ranks.ae.top[0].name).toBe('Passport Tracker');
      expect(fetchSpy.mock.calls[0][0]).toContain('apps.apple.com/ae/iphone/search?term=passport%20expiry');
    } finally {
      fetchSpy.mockRestore();
    }
  });
});

describe('App Store autocomplete', () => {
  it('reads suggested terms from the hints plist', () => {
    const xml = '<plist><dict><key>hints</key><array><dict><key>term</key><string>trackpad for mac</string></dict><dict><key>term</key><string>peekdeck: remote &amp; trackpad</string></dict></array></dict></plist>';
    expect(aso.parseHints(xml)).toEqual(['trackpad for mac', 'peekdeck: remote & trackpad']);
    expect(aso.parseHints('')).toEqual([]);
  });
});
