import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb, seedUserAndSite } from './helpers/db';

let client;
vi.mock('@/lib/db', () => ({ getDb: async () => client }));

const data = await import('@/lib/app-data');
const jwt = await import('@/lib/jwt');
const store = await import('@/lib/app-store');
const play = await import('@/lib/google-play');
const sync = await import('@/lib/app-sync');
const { appReport, agentApp } = await import('@/lib/app-report');

const SALES_HEADER = [
  'Provider', 'Provider Country', 'SKU', 'Developer', 'Title', 'Version', 'Product Type Identifier', 'Units',
  'Developer Proceeds', 'Begin Date', 'End Date', 'Customer Currency', 'Country Code', 'Currency of Proceeds',
  'Apple Identifier', 'Customer Price', 'Promo Code', 'Parent Identifier', 'Subscription', 'Period',
];

function salesRow(v) {
  const row = Object.fromEntries(SALES_HEADER.map((h) => [h, '']));
  Object.assign(row, { Provider: 'APPLE', 'Begin Date': '12/08/2026', 'End Date': '12/08/2026' }, v);
  return SALES_HEADER.map((h) => row[h]).join('\t');
}

const SALES_TSV = [
  SALES_HEADER.join('\t'),
  salesRow({ SKU: 'evervalid', 'Product Type Identifier': '1F', Units: '12', 'Country Code': 'US', 'Apple Identifier': '6833135509', 'Developer Proceeds': '0', 'Currency of Proceeds': 'USD' }),
  salesRow({ SKU: 'evervalid', 'Product Type Identifier': '1F', Units: '3', 'Country Code': 'DE', 'Apple Identifier': '6833135509', 'Developer Proceeds': '0', 'Currency of Proceeds': 'EUR' }),
  salesRow({ SKU: 'evervalid', 'Product Type Identifier': '3F', Units: '2', 'Country Code': 'US', 'Apple Identifier': '6833135509' }),
  salesRow({ SKU: 'evervalid', 'Product Type Identifier': '7F', Units: '40', 'Country Code': 'US', 'Apple Identifier': '6833135509' }),
  salesRow({ SKU: 'pro_monthly', 'Product Type Identifier': 'IAY', Units: '2', 'Country Code': 'US', 'Apple Identifier': '9000000001', 'Parent Identifier': 'evervalid', 'Developer Proceeds': '2.79', 'Currency of Proceeds': 'USD' }),
  salesRow({ SKU: 'pro_monthly', 'Product Type Identifier': 'IAY', Units: '-1', 'Country Code': 'US', 'Apple Identifier': '9000000001', 'Parent Identifier': 'evervalid', 'Developer Proceeds': '2.79', 'Currency of Proceeds': 'USD' }),
  salesRow({ SKU: 'other', 'Product Type Identifier': '1F', Units: '5', 'Country Code': 'FR', 'Apple Identifier': '111111111' }),
].join('\n');

function utf16(text) {
  return Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')]);
}

const INSTALLS_CSV = [
  'Date,Package Name,Current Device Installs,Installs on active devices,Daily Device Installs,Daily Device Uninstalls,Daily Device Upgrades,Current User Installs,Total User Installs,Daily User Installs,Daily User Uninstalls',
  '2026-12-01,com.widgetsflow.pocket,100,90,7,1,12,95,400,6,1',
  '2026-12-02,com.widgetsflow.pocket,104,93,5,0,3,99,405,5,0',
].join('\n');
const RATINGS_CSV = ['Date,Package Name,Daily Average Rating,Total Average Rating', '2026-12-01,com.widgetsflow.pocket,5.00,4.41', '2026-12-02,com.widgetsflow.pocket,,4.42'].join('\n');

describe('app ids and report files', () => {
  it('finds the Apple ID and package name in what was typed', () => {
    expect(data.parseAppStoreId('https://apps.apple.com/us/app/evervalid/id6833135509')).toBe('6833135509');
    expect(data.parseAppStoreId('apps.apple.com/app/id6833135509?l=en')).toBe('6833135509');
    expect(data.parseAppStoreId('6833135509')).toBe('6833135509');
    expect(data.parseAppStoreId('chromewebstore.google.com/detail/x')).toBeNull();
    expect(data.parsePlayPackage('https://play.google.com/store/apps/details?id=com.widgetsflow.pocket&hl=en')).toBe('com.widgetsflow.pocket');
    expect(data.parsePlayPackage('com.example.app')).toBe('com.example.app');
    expect(data.parsePlayPackage('not a package')).toBeNull();
  });

  it('reads quoted CSV and UTF-16 files by column name', () => {
    const rows = data.recordsOf('a,b\n"x, y","say ""hi"""\n');
    expect(rows).toEqual([{ a: 'x, y', b: 'say "hi"' }]);
    expect(data.decodeReport(utf16('Date,X\n2026-12-01,1'))).toBe('Date,X\n2026-12-01,1');
    expect(data.isoDate('12/08/2026')).toBe('2026-12-08');
  });

  it('folds a day of Apple sales into per-app totals, crediting in-app purchases by parent SKU', () => {
    const apps = store.summarizeSales(data.recordsOf(SALES_TSV, '\t'));
    const a = apps.get('6833135509');
    expect(a).toMatchObject({ installs: 15, redownloads: 2, updates: 40, iapUnits: 1, refunds: 1, date: '2026-12-08' });
    expect(a.countries).toEqual({ US: 12, DE: 3 });
    expect(a.proceeds).toEqual({ USD: 2.79 });
    expect(apps.get('111111111').installs).toBe(5);
    expect(apps.has('9000000001')).toBe(false);
  });

  it('folds Play installs and ratings', () => {
    const days = play.summarizeInstalls(INSTALLS_CSV);
    expect(days.get('2026-12-01')).toMatchObject({ installs: 6, uninstalls: 1, updates: 12, activeDevices: 90, totalInstalls: 400 });
    const byCountry = play.summarizeInstalls('Date,Package Name,Country,Daily User Installs,Daily User Uninstalls\n2026-12-01,p,US,4,0\n2026-12-01,p,DE,2,1\n');
    expect(byCountry.get('2026-12-01')).toMatchObject({ installs: 6, uninstalls: 1, countries: { US: 4, DE: 2 }, hasActive: false });
    expect(play.summarizeRatings(RATINGS_CSV).get('2026-12-02')).toEqual({ average: 4.42 });
  });

  it('rejects malformed credentials before calling anyone', () => {
    expect(() => store.cleanAppStoreInput({ issuerId: 'x', keyId: '2X9R4HXF34', privateKey: '-----BEGIN PRIVATE KEY-----' })).toThrow(/issuer/i);
    expect(() => play.cleanPlayInput({ serviceAccount: '{"type":"user"}' })).toThrow(/service account/);
    expect(() => play.cleanPlayInput({ serviceAccount: { type: 'service_account', client_email: 'a@b', private_key: 'k' }, bucket: 'my-bucket' })).toThrow(/pubsite_prod/);
    expect(play.cleanPlayInput({ serviceAccount: { type: 'service_account', client_email: 'a@b', private_key: 'k' }, bucket: 'gs://pubsite_prod_rev_123/stats' }).bucket).toBe('pubsite_prod_rev_123');
  });
});

describe('JWT signing', () => {
  const verify = (token, publicKey, alg) => {
    const [h, p, s] = token.split('.');
    const sig = Buffer.from(s, 'base64url');
    return alg === 'ES256'
      ? crypto.verify('sha256', Buffer.from(`${h}.${p}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, sig)
      : crypto.verify('sha256', Buffer.from(`${h}.${p}`), publicKey, sig);
  };

  it('signs App Store Connect tokens with ES256', async () => {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
    const token = await store.appStoreToken({ privateKey: pem, keyId: '2X9R4HXF34', issuerId: 'iss' }, 1_800_000_000_000);
    const [h, p] = token.split('.').slice(0, 2).map((x) => JSON.parse(Buffer.from(x, 'base64url').toString()));
    expect(h).toEqual({ kid: '2X9R4HXF34', alg: 'ES256', typ: 'JWT' });
    expect(p).toMatchObject({ iss: 'iss', aud: 'appstoreconnect-v1' });
    expect(p.exp - p.iat).toBeLessThanOrEqual(20 * 60);
    expect(verify(token, publicKey, 'ES256')).toBe(true);
  });

  it('signs service-account assertions with RS256', async () => {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
    const token = await jwt.signRs256(pem, {}, { iss: 'a@b', aud: 'x' });
    expect(verify(token, publicKey, 'RS256')).toBe(true);
    // Keys pasted from JSON keep literal "\n" sequences.
    const escaped = await jwt.signRs256(pem.replace(/\n/g, '\\n'), {}, { iss: 'a@b' });
    expect(verify(escaped, publicKey, 'RS256')).toBe(true);
  });
});

describe('syncing app products', () => {
  let iosId;
  let androidId;
  let calls;

  const ecKey = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' });
  const rsaKey = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });

  beforeEach(async () => {
    client = createTestDb();
    const s = await seedUserAndSite(client, { domain: 'apps.apple.com/app/id6833135509', kind: 'ios_app' });
    iosId = s.siteId;
    const a = await client
      .prepare("INSERT INTO sites (user_id, domain, name, kind) VALUES (?, 'com.widgetsflow.pocket', 'Pocket', 'android_app')")
      .run(s.userId);
    androidId = Number(a.lastInsertRowid);
    calls = [];

    vi.stubGlobal('fetch', async (url, init = {}) => {
      const u = String(url);
      calls.push(u);
      if (u.startsWith('https://api.appstoreconnect.apple.com/v1/apps?')) {
        return Response.json({ data: [{ id: '6833135509', attributes: { name: 'Evervalid', sku: 'evervalid', bundleId: 'com.wf.evervalid' } }] });
      }
      if (u.includes('/v1/salesReports')) {
        const date = new URL(u).searchParams.get('filter[reportDate]');
        if (date.endsWith('-08')) return new Response(zlib.gzipSync(SALES_TSV), { status: 200 });
        return Response.json({ errors: [{ title: 'Not found', detail: 'There were no sales for the date specified.' }] }, { status: 404 });
      }
      if (u.includes('/customerReviews')) {
        return Response.json({ data: [{ id: 'r1', attributes: { rating: 5, title: 'Great', body: 'Works', reviewerNickname: 'kai', territory: 'USA', createdDate: '2026-12-07T10:00:00-08:00' } }] });
      }
      if (u.startsWith('https://apps.apple.com/us/app/id')) {
        return new Response(
          '<meta property="og:title" content="Evervalid App - App Store">' +
            '<script type="application/ld+json">{"aggregateRating":{"@type":"AggregateRating","ratingValue":4.678,"reviewCount":31}}</script>'
        );
      }
      if (u === 'https://oauth2.googleapis.com/token') {
        expect(String(init.body)).toContain('grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer');
        return Response.json({ access_token: 'ya29.test' });
      }
      if (u.includes('storage.googleapis.com')) {
        const path = decodeURIComponent(u.split('/o/')[1].split('?')[0]);
        if (path === 'stats/installs/installs_com.widgetsflow.pocket_202612_overview.csv') return new Response(utf16(INSTALLS_CSV));
        if (path === 'stats/ratings/ratings_com.widgetsflow.pocket_202612_overview.csv') return new Response(utf16(RATINGS_CSV));
        return new Response('Not found', { status: 404 });
      }
      if (u.includes('/reviews?')) {
        return Response.json({ reviews: [{ reviewId: 'g1', authorName: 'Ana', comments: [{ userComment: { text: ' Nice ', starRating: 4, lastModified: { seconds: '1796000000' }, appVersionName: '2.1' } }] }] });
      }
      if (u.includes('crashRateMetricSet:query')) {
        return Response.json({ rows: [{ startTime: { year: 2026, month: 12, day: 1 }, metrics: [{ metric: 'crashRate', decimalValue: { value: '0.0042' } }, { metric: 'userPerceivedCrashRate', decimalValue: { value: '0.002' } }] }] });
      }
      if (u.includes('anrRateMetricSet:query')) {
        return Response.json({ rows: [{ startTime: { year: 2026, month: 12, day: 1 }, metrics: [{ metric: 'anrRate', decimalValue: { value: '0.001' } }] }] });
      }
      throw new Error(`unexpected fetch ${u}`);
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('marks apps as not connected until credentials are saved', async () => {
    const out = await sync.syncAllApps({ now: new Date('2026-12-10T18:00:00Z') });
    expect(out.synced).toBe(2);
    const links = await client.prepare('SELECT site_id, store, app_ref, status, last_error FROM app_links ORDER BY site_id').all();
    expect(links).toMatchObject([
      { site_id: iosId, store: 'app_store', app_ref: '6833135509', status: 'error' },
      { site_id: androidId, store: 'google_play', app_ref: 'com.widgetsflow.pocket', status: 'error' },
    ]);
    expect(links[0].last_error).toMatch(/App Store Connect is not connected/);
    expect(calls).toEqual([]);
  });

  it('pulls App Store sales, reviews and rating, and Play installs, ratings, reviews and vitals', async () => {
    await store.saveAppStoreCredentials({ issuerId: '57246542-96fe-1a63-e053-0824d011072a', keyId: '2X9R4HXF34', privateKey: ecKey, vendorNumber: '85012345' });
    await play.savePlayCredentials({ account: { client_email: 'sync@proj.iam.gserviceaccount.com', private_key: rsaKey }, bucket: 'pubsite_prod_rev_123' });

    const now = new Date('2026-12-10T18:00:00Z');
    const out = await sync.syncAllApps({ now });
    expect(out.appStore.stopped).toBeUndefined();
    expect(out.googlePlay.stopped).toBeUndefined();

    // iOS: 30 days backfilled, one report per day for the whole account.
    expect(calls.filter((u) => u.includes('/v1/salesReports')).length).toBe(30);
    const day = await client.prepare('SELECT * FROM app_daily WHERE site_id = ? AND date = ?').get(iosId, '2026-12-08');
    expect(day).toMatchObject({ installs: 15, redownloads: 2, updates: 40, iap_units: 1, refunds: 1 });
    const empty = await client.prepare('SELECT installs FROM app_daily WHERE site_id = ? AND date = ?').get(iosId, '2026-12-07');
    expect(empty.installs).toBe(0);
    expect(await client.prepare('SELECT country, installs FROM app_daily_countries WHERE site_id = ? ORDER BY country').all(iosId)).toEqual([
      { country: 'DE', installs: 3 },
      { country: 'US', installs: 12 },
    ]);
    expect(await client.prepare('SELECT currency, amount FROM app_proceeds WHERE site_id = ?').all(iosId)).toEqual([{ currency: 'USD', amount: 2.79 }]);
    const link = await client.prepare('SELECT status, app_name, last_error FROM app_links WHERE site_id = ?').get(iosId);
    expect(link).toEqual({ status: 'active', app_name: 'Evervalid', last_error: null });

    // Android.
    const g = await client.prepare('SELECT * FROM app_daily WHERE site_id = ? AND date = ?').get(androidId, '2026-12-01');
    expect(g).toMatchObject({ installs: 6, uninstalls: 1, active_devices: 90, total_installs: 400, rating_avg: 4.41 });
    const review = await client.prepare("SELECT body, rating, app_version FROM app_reviews WHERE store = 'google_play'").get();
    expect(review).toEqual({ body: 'Nice', rating: 4, app_version: '2.1' });
    const vit = await client.prepare('SELECT crash_rate, anr_rate, user_crash_rate FROM app_vitals WHERE site_id = ?').get(androidId);
    expect(vit).toEqual({ crash_rate: 0.0042, anr_rate: 0.001, user_crash_rate: 0.002 });

    // Read side.
    const report = await appReport(client, { id: iosId, kind: 'ios_app' }, { from: '2026-12-01', to: '2026-12-10' });
    expect(report.totals).toMatchObject({ installs: 15, updates: 40, rating: { average: 4.68, count: 31 } });
    expect(report.reviews.recent[0]).toMatchObject({ title: 'Great', rating: 5 });
    const agent = await agentApp(client, { id: androidId, kind: 'android_app' }, { days: 10, now: new Date('2026-12-10T12:00:00Z') });
    expect(agent.totals).toMatchObject({ installs: 11, uninstalls: 1, active_devices: { value: 93 } });
    expect(await agentApp(client, { id: 1, kind: 'website' })).toBeNull();

    // A second run the same day is skipped as fresh; a forced run only refreshes the last days.
    calls = [];
    expect((await sync.syncAllApps({ now })).synced).toBe(0);
    await sync.syncAllApps({ now, force: true });
    expect(calls.filter((u) => u.includes('/v1/salesReports')).length).toBeLessThanOrEqual(5);
  });

  it('does not let a review id from one product overwrite another product’s review', async () => {
    await client.prepare("INSERT INTO app_reviews (store, review_id, site_id, rating, body) VALUES ('google_play', 'g1', ?, 1, 'theirs')").run(iosId);
    await client.batch(sync.buildReviewStatements(androidId, 'google_play', [{ id: 'g1', rating: 5, body: 'mine' }]));
    const row = await client.prepare("SELECT site_id, body FROM app_reviews WHERE review_id = 'g1'").get();
    expect(row).toEqual({ site_id: iosId, body: 'theirs' });
  });
});

describe('App Store page', () => {
  // As on the live Distract Mac app page (no ratings yet), 2026-12-12: a placeholder
  // share image, and the icon in the JSON-LD.
  const DISTRACT_MAC =
    '<meta property="og:title" content="Distract: Feed Blocker App - App Store">' +
    '<meta property="og:image" content="https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/c8/7c/d1/c87cd1ea-5ca3-fe5c-68df-c46fbfb9cace/Placeholder.mill/1200x630wa.jpg">' +
    '<script type="application/ld+json">{"@type":"SoftwareApplication","name":"Distract: Feed Blocker","description":"Blocks feeds.","image":"https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/7d/ee/6e/7dee6e08-9121-e679-6c8b-77d37eb3279b/AppIcon-0-0-85-220-0-5-0-2x.png/1200x630bb.png"}</script>';

  it('reads the name and a square icon, and no rating before there are any', () => {
    expect(store.parseAppStorePage(DISTRACT_MAC)).toEqual({
      name: 'Distract: Feed Blocker',
      icon: 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/7d/ee/6e/7dee6e08-9121-e679-6c8b-77d37eb3279b/AppIcon-0-0-85-220-0-5-0-2x.png/512x512bb.png',
      average: null,
      count: null,
    });
  });

  it('reads the rating from the page JSON-LD', () => {
    const html = `${DISTRACT_MAC}<script type="application/ld+json">{"aggregateRating":{"@type":"AggregateRating","ratingValue":4.7,"reviewCount":19130313,"bestRating":"5"}}</script>`;
    expect(store.parseAppStorePage(html)).toMatchObject({ average: 4.7, count: 19130313 });
  });

  it('keeps no icon when the share image is not the app icon', () => {
    const html = '<meta property="og:title" content="X App - App Store"><meta property="og:image" content="https://is1-ssl.mzstatic.com/image/thumb/P/v4/Placeholder.mill/1200x630wa.jpg">';
    expect(store.parseAppStorePage(html).icon).toBeNull();
    expect(store.parseAppStorePage('<html>gone</html>')).toBeNull();
  });
});
