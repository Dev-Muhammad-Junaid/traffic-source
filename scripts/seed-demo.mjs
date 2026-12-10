#!/usr/bin/env node
/**
 * Demo data for local development: one user, six products (two websites, a
 * Chrome extension, a Cal.com link, an iOS app and an Android app with no
 * visits yet), ~200 days of sessions across every channel including AI
 * assistants, plus Search Console and GA4 rows. Local only.
 *
 *   node scripts/seed-demo.mjs > /tmp/demo.sql
 *   npx wrangler d1 migrations apply traffic-source-db --local
 *   npx wrangler d1 execute traffic-source-db --local --file /tmp/demo.sql
 *
 * Sign in at http://localhost:3000/login with the DEMO_EMAIL and
 * DEMO_PASSWORD below. Running it again replaces the demo user's products.
 * Never run the output against a remote database.
 */
import bcrypt from 'bcryptjs';

export const DEMO_EMAIL = 'demo@traffic-source.test';
export const DEMO_PASSWORD = 'demo-local-only';
const DAYS = 200;

// Deterministic so screenshots stay comparable between runs.
let seed = 20261210;
function rand() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}
const pick = (items) => {
  const total = items.reduce((n, [, w]) => n + w, 0);
  let r = rand() * total;
  for (const [v, w] of items) {
    if ((r -= w) <= 0) return v;
  }
  return items[items.length - 1][0];
};
const q = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

const PRODUCTS = [
  { key: 'northwind', name: 'Northwind', domain: 'northwind.test', kind: 'website', perDay: 26, growth: 0.004, pages: ['/', '/pricing', '/blog/ai-search-guide', '/blog/keyword-research', '/docs', '/changelog'], gsc: true, ga4: true },
  { key: 'pagefold', name: 'Pagefold', domain: 'pagefold.test', kind: 'website', perDay: 9, growth: 0.002, pages: ['/', '/templates', '/blog/print-layouts'], gsc: true },
  { key: 'tabsnooze', name: 'Tabsnooze', domain: 'chromewebstore.google.com/detail/tabsnooze', kind: 'chrome_extension', perDay: 6, growth: 0.006, pages: ['/', '/welcome', '/settings'] },
  { key: 'call', name: 'Book a call', domain: 'cal.com/demo/30min', kind: 'cal_link', perDay: 2, growth: 0, pages: ['/demo/30min'] },
  { key: 'keepsake', name: 'Keepsake', domain: 'apps.apple.com/app/id000000001', kind: 'ios_app', perDay: 3, growth: 0.003, pages: ['/home', '/add', '/paywall'] },
  { key: 'pocketlist', name: 'Pocketlist', domain: 'com.example.pocketlist', kind: 'android_app', perDay: 0, growth: 0, pages: ['/'] },
];

const SOURCES = [
  [{ ref: null }, 46],
  [{ ref: 'www.google.com' }, 24],
  [{ ref: 'www.bing.com' }, 3],
  [{ ref: 'chatgpt.com' }, 4],
  [{ ref: 'www.perplexity.ai' }, 2],
  [{ ref: 'gemini.google.com' }, 1],
  [{ ref: 'claude.ai' }, 1],
  [{ ref: 'x.com' }, 4],
  [{ ref: 'www.reddit.com' }, 4],
  [{ ref: null, utm: 'newsletter', medium: 'email' }, 4],
  [{ ref: 'www.producthunt.com' }, 3],
  [{ ref: 'github.com' }, 3],
  [{ ref: null, utm: 'chatgpt.com' }, 1],
];
const COUNTRIES = [['US', 34], ['GB', 12], ['DE', 9], ['IN', 10], ['CA', 6], ['FR', 5], ['BR', 5], ['AU', 4], ['PK', 5]];
const CITIES = { US: 'New York', GB: 'London', DE: 'Berlin', IN: 'Bengaluru', CA: 'Toronto', FR: 'Paris', BR: 'São Paulo', AU: 'Sydney', PK: 'Lahore' };
const DEVICES = [
  [{ device: 'desktop', os: 'macOS', browser: 'Chrome' }, 30],
  [{ device: 'desktop', os: 'Windows', browser: 'Chrome' }, 18],
  [{ device: 'desktop', os: 'Windows', browser: 'Edge' }, 6],
  [{ device: 'desktop', os: 'macOS', browser: 'Safari' }, 6],
  [{ device: 'mobile', os: 'iOS', browser: 'Mobile Safari' }, 22],
  [{ device: 'mobile', os: 'Android', browser: 'Chrome' }, 14],
  [{ device: 'tablet', os: 'iPadOS', browser: 'Mobile Safari' }, 4],
];

const out = [];
const emit = (s) => out.push(s);

const hash = bcrypt.hashSync(DEMO_PASSWORD, 10);
emit('CREATE TABLE IF NOT EXISTS _demo_site (k TEXT PRIMARY KEY, id INTEGER);');
emit(`DELETE FROM sites WHERE user_id IN (SELECT id FROM users WHERE email = ${q(DEMO_EMAIL)});`);
emit(`INSERT INTO users (email, password_hash, name) VALUES (${q(DEMO_EMAIL)}, ${q(hash)}, 'Demo') ON CONFLICT(email) DO UPDATE SET password_hash = excluded.password_hash;`);

// Placeholder Google connections so the Search Console and GA4 pages show
// the seeded rows. The token is fake: a real sync from here will fail.
for (const table of ['gsc_connections', 'ga4_connections']) {
  emit(`INSERT OR REPLACE INTO ${table} (user_id, google_email, refresh_token) SELECT id, 'demo@example.test', 'demo-placeholder-token' FROM users WHERE email = ${q(DEMO_EMAIL)};`);
}

const today = new Date();
today.setUTCHours(0, 0, 0, 0);
const isoDay = (offset) => {
  const d = new Date(today);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

let sid = 0;
for (const p of PRODUCTS) {
  emit(`INSERT INTO sites (user_id, domain, name, kind) SELECT id, ${q(p.domain)}, ${q(p.name)}, ${q(p.kind)} FROM users WHERE email = ${q(DEMO_EMAIL)};`);
  const site = `(SELECT s.id FROM sites s JOIN users u ON u.id = s.user_id WHERE u.email = ${q(DEMO_EMAIL)} AND s.domain = ${q(p.domain)})`;
  emit(`INSERT OR REPLACE INTO _demo_site (k, id) VALUES (${q(p.key)}, ${site});`);
  const siteRef = `(SELECT id FROM _demo_site WHERE k = ${q(p.key)})`;

  const sessions = [];
  const views = [];
  for (let offset = -(DAYS - 1); offset <= 0 && p.perDay > 0; offset++) {
    const weekday = new Date(`${isoDay(offset)}T00:00:00Z`).getUTCDay();
    const weekly = weekday === 0 || weekday === 6 ? 0.7 : 1.1;
    const trend = 1 + p.growth * (offset + DAYS);
    const n = Math.max(0, Math.round(p.perDay * weekly * trend * (0.6 + rand() * 0.8)));
    for (let i = 0; i < n; i++) {
      sid += 1;
      const id = `demo${sid}`;
      const src = pick(SOURCES);
      const country = pick(COUNTRIES);
      const dev = pick(DEVICES);
      const entry = p.pages[Math.floor(rand() * p.pages.length)];
      const pages = 1 + Math.floor(rand() * rand() * 5);
      const hour = String(Math.floor(rand() * 24)).padStart(2, '0');
      const min = String(Math.floor(rand() * 60)).padStart(2, '0');
      const ts = `${isoDay(offset)} ${hour}:${min}:00`;
      const visitor = `dv${Math.floor(rand() * p.perDay * DAYS * 0.7)}`;
      const duration = pages === 1 ? Math.floor(rand() * 40) : 30 + Math.floor(rand() * 400);
      sessions.push(
        `(${q(id)}, ${siteRef}, ${q(visitor)}, ${q(ts)}, ${q(ts)}, ${q(entry)}, ${q(entry)}, ${q(src.ref ? `https://${src.ref}/` : null)}, ${q(src.ref)}, ${q(src.utm || null)}, ${q(src.medium || null)}, ${q(country)}, ${q(CITIES[country])}, ${q(dev.browser)}, ${q(dev.os)}, ${q(dev.device)}, ${pages}, ${pages === 1 ? 1 : 0}, ${duration})`
      );
      for (let v = 0; v < pages; v++) {
        const path = v === 0 ? entry : p.pages[Math.floor(rand() * p.pages.length)];
        views.push(`(${siteRef}, ${q(id)}, ${q(visitor)}, ${q(path)}, ${q(ts)})`);
      }
    }
  }
  for (let i = 0; i < sessions.length; i += 200) {
    emit(
      `INSERT INTO sessions (id, site_id, visitor_id, started_at, last_activity, entry_page, exit_page, referrer, referrer_domain, utm_source, utm_medium, country, city, browser, os, device_type, page_count, is_bounce, duration) VALUES ${sessions.slice(i, i + 200).join(',')};`
    );
  }
  for (let i = 0; i < views.length; i += 300) {
    emit(`INSERT INTO page_views (site_id, session_id, visitor_id, pathname, timestamp) VALUES ${views.slice(i, i + 300).join(',')};`);
  }

  if (p.gsc) {
    emit(`INSERT INTO gsc_site_links (site_id, gsc_property, status, last_sync_at) VALUES (${siteRef}, ${q(`sc-domain:${p.domain}`)}, 'active', datetime('now'));`);
    const totals = [];
    const queries = [];
    const terms = p.key === 'northwind' ? ['northwind analytics', 'ai search visibility', 'chatgpt referral traffic', 'keyword research tool', 'track perplexity visits'] : ['print layout templates', 'pagefold', 'zine template'];
    for (let offset = -(DAYS - 1); offset <= -2; offset++) {
      const clicks = Math.round((p.perDay / 3) * (0.5 + rand()));
      const impressions = clicks * (20 + Math.floor(rand() * 30));
      const position = 8 + rand() * 12;
      totals.push(`(${siteRef}, ${q(isoDay(offset))}, ${clicks}, ${impressions}, ${impressions ? clicks / impressions : 0}, ${position.toFixed(2)})`);
      for (const term of terms) {
        const c = Math.round(clicks * rand() * 0.5);
        const imp = Math.round(impressions * rand() * 0.4) + c;
        queries.push(`(${siteRef}, ${q(isoDay(offset))}, ${q(term)}, ${q(`https://${p.domain}/`)}, ${c}, ${imp}, ${imp ? c / imp : 0}, ${(4 + rand() * 20).toFixed(2)})`);
      }
    }
    emit(`INSERT INTO gsc_daily_totals (site_id, date, clicks, impressions, ctr, position) VALUES ${totals.join(',')};`);
    for (let i = 0; i < queries.length; i += 300) {
      emit(`INSERT INTO gsc_daily (site_id, date, query, page, clicks, impressions, ctr, position) VALUES ${queries.slice(i, i + 300).join(',')};`);
    }
  }

  if (p.ga4) {
    emit(`INSERT INTO ga4_site_links (site_id, property_id, property_name, status, last_sync_at) VALUES (${siteRef}, 'properties/000000001', 'Northwind demo', 'active', datetime('now'));`);
    const rows = [];
    for (let offset = -(DAYS - 1); offset <= -1; offset++) {
      const s = Math.round(p.perDay * 1.15 * (0.6 + rand() * 0.8));
      rows.push(`(${siteRef}, ${q(isoDay(offset))}, ${s}, ${Math.round(s * 0.8)}, ${Math.round(s * 0.5)}, ${Math.round(s * 2.1)}, ${Math.round(s * 0.55)}, ${(40 + rand() * 120).toFixed(1)}, ${Math.round(s * 0.04)})`);
    }
    emit(`INSERT INTO ga4_daily (site_id, date, sessions, users, new_users, pageviews, engaged_sessions, avg_session_duration, key_events) VALUES ${rows.join(',')};`);
  }
}

// Roll sessions up into daily_stats the way the aggregate cron does.
emit(`INSERT OR REPLACE INTO daily_stats (site_id, date, visitors, sessions, page_views, bounces, avg_duration)
  SELECT s.site_id, date(s.started_at), COUNT(DISTINCT s.visitor_id), COUNT(*), SUM(s.page_count), SUM(s.is_bounce), AVG(s.duration)
  FROM sessions s WHERE s.site_id IN (SELECT id FROM _demo_site) AND date(s.started_at) < date('now')
  GROUP BY s.site_id, date(s.started_at);`);
emit('DROP TABLE IF EXISTS _demo_site;');

process.stdout.write(out.join('\n') + '\n');
