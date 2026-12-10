import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb, seedUserAndSite, mockReqRes } from './helpers/db';

let client;
let authUser = null;

vi.mock('@/lib/db', () => ({ getDb: async () => client }));
vi.mock('@/lib/auth', () => ({ getAuthUser: () => authUser }));

const { default: overviewHandler } = await import('@/pages/api/analytics/[siteId]/overview');
const { default: sharedHandler } = await import('@/pages/api/shared/[slug]');

function day(offset) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

let seq = 0;
function session(siteId, offset, { bounce, duration }) {
  seq += 1;
  client.raw
    .prepare(
      `INSERT INTO sessions (id, site_id, visitor_id, started_at, last_activity, entry_page, page_count, is_bounce, duration)
       VALUES (?, ?, ?, ?, ?, '/', ?, ?, ?)`
    )
    .run(`q${seq}`, siteId, `v${seq}`, `${day(offset)} 12:00:00`, `${day(offset)} 12:05:00`, bounce ? 1 : 2, bounce ? 1 : 0, duration);
}

// What production looks like: the tracker keeps visitors/sessions/pageviews in
// daily_stats but never writes bounces or avg_duration, so they stay 0.
function dailyStats(siteId, offset, sessions) {
  client.raw
    .prepare('INSERT INTO daily_stats (site_id, date, visitors, sessions, page_views, bounces, avg_duration) VALUES (?, ?, ?, ?, ?, 0, 0)')
    .run(siteId, day(offset), sessions, sessions, sessions * 2);
}

describe('bounce rate and session time without filters', () => {
  let siteId;

  beforeEach(async () => {
    client = createTestDb();
    seq = 0;
    const seeded = await seedUserAndSite(client, { domain: 'quality.test' });
    siteId = seeded.siteId;
    authUser = { userId: seeded.userId };

    // Current 7 days: 4 sessions, 3 bounces, average 25s.
    session(siteId, -1, { bounce: true, duration: 10 });
    session(siteId, -2, { bounce: true, duration: 20 });
    session(siteId, -2, { bounce: true, duration: 30 });
    session(siteId, -3, { bounce: false, duration: 40 });
    dailyStats(siteId, -1, 1);
    dailyStats(siteId, -2, 2);
    dailyStats(siteId, -3, 1);

    // Previous 7 days: 2 sessions, 1 bounce, average 50s.
    session(siteId, -10, { bounce: true, duration: 40 });
    session(siteId, -11, { bounce: false, duration: 60 });
    dailyStats(siteId, -10, 1);
    dailyStats(siteId, -11, 1);
  });

  it('dashboard overview reads them from sessions, not the empty daily_stats columns', async () => {
    const { req, res } = mockReqRes({ query: { siteId: String(siteId), period: '7d', exclude_internal: '0' } });
    await overviewHandler(req, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.current.bounceRate).toBe(75);
    expect(res.body.current.avgDuration).toBe(25);
    expect(res.body.current.visitors).toBe(4); // still from daily_stats
    expect(res.body.changes.bounceRate).toBe(50); // 75% vs 50%
    expect(res.body.changes.avgDuration).toBe(-50); // 25s vs 50s
  });

  it('public share page does the same', async () => {
    client.raw.prepare("UPDATE sites SET is_public = 1, public_slug = 'quality' WHERE id = ?").run(siteId);
    const { req, res } = mockReqRes({ query: { slug: 'quality', period: '7d' } });
    await sharedHandler(req, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.current.bounceRate).toBe(75);
    expect(res.body.current.avgDuration).toBe(25);
    // The chart needs a list of days, not a pending query.
    expect(Array.isArray(res.body.timeSeries)).toBe(true);
    expect(res.body.timeSeries.length).toBeGreaterThan(0);
  });
});
