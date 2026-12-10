import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb, seedUserAndSite, mockReqRes } from './helpers/db';

let client;
let authUser = null;
vi.mock('@/lib/db', () => ({ getDb: async () => client }));
vi.mock('@/lib/auth', () => ({ getAuthUser: () => authUser }));

const { fillDailyGaps } = await import('@/components/charts/TimeSeriesChart');
const { publicSite } = await import('@/lib/analytics');
const { default: overviewHandler } = await import('@/pages/api/analytics/[siteId]/overview');
const { default: snippetHandler } = await import('@/pages/api/sites/[id]/snippet');

describe('daily chart gaps', () => {
  it('fills missing days with zero so lone days are not bridged', () => {
    const out = fillDailyGaps([{ date: '2026-12-01', n: 1 }, { date: '2026-12-04', n: 1 }], 'n');
    expect(out.map((d) => [d.date, d.n])).toEqual([
      ['2026-12-01', 1],
      ['2026-12-02', 0],
      ['2026-12-03', 0],
      ['2026-12-04', 1],
    ]);
  });

  it('stretches to the given range and leaves hourly series alone', () => {
    expect(fillDailyGaps([{ date: '2026-12-02', n: 3 }], 'n', { from: '2026-12-01', to: '2026-12-03' }).length).toBe(3);
    const hourly = [{ date: '2026-12-02 10:00', n: 1 }];
    expect(fillDailyGaps(hourly, 'n')).toBe(hourly);
  });
});

describe('the Stripe key stays on the server', () => {
  beforeEach(async () => {
    client = createTestDb();
  });

  it('publicSite drops the key and says whether one is set', () => {
    expect(publicSite({ id: 1, stripe_secret_key: 'sk_live_x' })).toEqual({ id: 1, stripe_connected: true });
    expect(publicSite({ id: 1, stripe_secret_key: null })).toEqual({ id: 1, stripe_connected: false });
  });

  it('overview and snippet responses never contain it', async () => {
    const { userId, siteId } = await seedUserAndSite(client);
    authUser = { userId };
    await client.prepare("UPDATE sites SET stripe_secret_key = 'rk_live_secret123' WHERE id = ?").run(siteId);

    const o = mockReqRes({ query: { siteId: String(siteId), period: '7d' } });
    await overviewHandler(o.req, o.res);
    expect(o.res.statusCode).toBe(200);
    expect(JSON.stringify(o.res.body)).not.toContain('rk_live_secret123');
    expect(o.res.body.site.stripe_connected).toBe(true);

    const s = mockReqRes({ query: { id: String(siteId) } });
    await snippetHandler(s.req, s.res);
    expect(JSON.stringify(s.res.body)).not.toContain('rk_live_secret123');
  });
});

describe('long analytics panels', () => {
  it('shows the top 10 rows and a Show all button, short lists whole', async () => {
    const React = (await import('react')).default;
    const { renderToString } = await import('react-dom/server');
    const { default: AnalyticsPanel } = await import('@/components/ui/AnalyticsPanel');
    const rows = (n) => Array.from({ length: n }, (_, i) => ({ name: `Country ${i}`, count: 100 - i }));
    const long = renderToString(React.createElement(AnalyticsPanel, { data: rows(30) }));
    expect((long.match(/class="analytics-row["\s]/g) || []).length).toBe(10);
    expect(long).toContain('Show all 30');
    const short = renderToString(React.createElement(AnalyticsPanel, { data: rows(12) }));
    expect((short.match(/class="analytics-row["\s]/g) || []).length).toBe(12);
    expect(short).not.toContain('Show all');
  });
});
