import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb, seedUserAndSite, mockReqRes } from './helpers/db';

let client;
let authUser = null;
vi.mock('@/lib/db', () => ({ getDb: async () => client }));
vi.mock('@/lib/auth', () => ({ getAuthUser: () => authUser }));

const ck = await import('@/lib/checkup');
const { default: checkupRoute } = await import('@/pages/api/checkup');

function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

describe('checkup helpers', () => {
  it('numbers ISO weeks across a year end', () => {
    expect(ck.isoWeek(new Date('2026-12-17T10:00:00Z'))).toBe('2026-W51');
    expect(ck.isoWeek(new Date('2027-01-01T10:00:00Z'))).toBe('2026-W53');
    expect(ck.isoWeek(new Date('2027-01-04T10:00:00Z'))).toBe('2027-W01');
  });

  it('keys a sentence the same when only its numbers change', () => {
    expect(ck.textKey('3 sitemap pages are not indexed.')).toBe(ck.textKey('12 sitemap pages are not indexed.'));
    expect(ck.textKey('Non-branded clicks fell 20%')).not.toBe(ck.textKey('Branded clicks fell 20%'));
  });

  it('sets a review date 17 days after an update ends', () => {
    expect(ck.updateStage({ begins_at: '2026-12-16T18:00:00Z', ends_at: null }, '2026-12-17')).toMatchObject({ stage: 'rolling', review_on: null });
    expect(ck.updateStage({ begins_at: '2026-12-08T08:29:00Z', ends_at: '2026-12-09T12:45:00Z' }, '2026-12-17')).toMatchObject({
      stage: 'settling',
      review_on: '2026-12-26',
    });
    expect(ck.updateStage({ begins_at: '2026-11-10T18:06:00Z', ends_at: '2026-11-24T14:03:00Z' }, '2026-12-17')).toMatchObject({
      stage: 'ready',
      review_on: '2026-12-11',
    });
  });

  it('puts the verdict that most needs a decision first', () => {
    expect(ck.worstVerdict(['steady', 'gain', null])).toBe('gain');
    expect(ck.worstVerdict(['gain', 'hit', 'mixed'])).toBe('hit');
    expect(ck.worstVerdict([null])).toBe(null);
  });

  it('gives advice that fits the kind of update', () => {
    expect(ck.updateAdvice('spam', 'hit', 'ready')).toMatch(/thin or mass-produced/);
    expect(ck.updateAdvice('core', 'hit', 'ready')).toMatch(/next core update/);
    expect(ck.updateAdvice('core', 'steady', 'ready')).toMatch(/No action/);
    expect(ck.updateAdvice('core', null, 'rolling')).toMatch(/Hold off/);
  });

  it('builds update rows per product and leaves out old and incident entries', () => {
    const updates = [
      { id: 'a', title: 'Nov core', kind: 'core', begins_at: '2026-11-10T00:00:00Z', ends_at: '2026-11-24T00:00:00Z' },
      { id: 'b', title: 'Old', kind: 'core', begins_at: '2026-03-01T00:00:00Z', ends_at: '2026-03-10T00:00:00Z' },
      { id: 'c', title: 'Outage', kind: 'incident', begins_at: '2026-12-01T00:00:00Z', ends_at: null },
    ];
    const reports = [
      {
        site: { id: 1, name: 'One' },
        report: { search: { linked: true, updates: [{ id: 'a', verdict: 'hit', impact: { status: 'ok', clicks_pct: -40, impressions_pct: -30, position_change: 2, before: { clicks_per_day: 5 } } }] } },
      },
      { site: { id: 2, name: 'Two' }, report: { search: { linked: false } } },
    ];
    const out = ck.buildUpdates(updates, reports, '2026-12-17');
    expect(out.map((u) => u.id)).toEqual(['a']);
    expect(out[0]).toMatchObject({ verdict: 'hit', stage: 'ready', key: 'update:a' });
    expect(out[0].products).toEqual([expect.objectContaining({ id: 1, verdict: 'hit', clicks_pct: -40, clicks_per_day: 5 })]);
  });

  it('marks routine items done for the current week only', () => {
    const now = new Date('2026-12-17T10:00:00Z');
    const data = { attention: [], setup: [], portfolio_gaps: [], updates: [] };
    const reviews = [
      { item_key: 'routine:attention:2026-W51', status: 'done', reviewed_at: '2026-12-16 10:00:00' },
      { item_key: 'routine:ai:2026-W50', status: 'done', reviewed_at: '2026-12-09 10:00:00' },
    ];
    const out = ck.applyReviews(data, reviews, now);
    expect(out.routine.find((r) => r.id === 'attention').done).toBe(true);
    expect(out.routine.find((r) => r.id === 'ai').done).toBe(false);
    expect(out.counts.routine_left).toBe(ck.ROUTINE.length - 1);
  });

  it('hides snoozed items until the snooze ends', () => {
    const data = { attention: [{ key: 'attn:1:x' }, { key: 'attn:1:y' }], setup: [], portfolio_gaps: [], updates: [] };
    const reviews = [
      { item_key: 'attn:1:x', status: 'snoozed', snooze_until: '2026-12-20' },
      { item_key: 'attn:1:y', status: 'snoozed', snooze_until: '2026-12-10' },
    ];
    const out = ck.applyReviews(data, reviews, new Date('2026-12-17T00:00:00Z'));
    expect(out.attention.map((a) => a.key)).toEqual(['attn:1:y']);
    expect(out.snoozed).toBe(1);
  });
});

describe('Checkup API', () => {
  let seeded;
  beforeEach(async () => {
    client = createTestDb();
    seeded = await seedUserAndSite(client, { domain: 'widgetsflow.com' });
    authUser = { userId: seeded.userId };
    await client.prepare("UPDATE sites SET name = 'Widgetsflow' WHERE id = ?").run(seeded.siteId);
  });

  async function call(opts) {
    const { req, res } = mockReqRes(opts);
    await checkupRoute(req, res);
    return res;
  }

  it('lists updates with each product result, setup gaps and the routine', async () => {
    const db = client;
    await db.prepare("INSERT INTO gsc_site_links (site_id, gsc_property) VALUES (?, 'sc-domain:widgetsflow.com')").run(seeded.siteId);
    const ended = addDays(new Date().toISOString().slice(0, 10), -30);
    const began = addDays(ended, -10);
    await db
      .prepare("INSERT INTO search_updates (id, title, kind, begins_at, ends_at, url) VALUES ('u1', 'Test core update', 'core', ?, ?, 'https://status.search.google.com/x')")
      .run(`${began}T10:00:00Z`, `${ended}T10:00:00Z`);
    for (let i = -60; i <= 0; i++) {
      const date = addDays(new Date().toISOString().slice(0, 10), i - 3);
      const after = date > ended;
      await db.prepare('INSERT INTO gsc_daily_totals (site_id, date, clicks, impressions, ctr, position) VALUES (?, ?, ?, ?, 0, 9)').run(seeded.siteId, date, after ? 2 : 10, after ? 200 : 1000);
    }
    const res = await call({ method: 'GET' });
    expect(res.statusCode).toBe(200);
    const u = res.body.updates.find((x) => x.id === 'u1');
    expect(u).toMatchObject({ stage: 'ready', verdict: 'hit' });
    expect(u.products[0]).toMatchObject({ name: 'Widgetsflow', verdict: 'hit' });
    expect(res.body.counts.updates_to_review).toBe(1);
    const gaps = res.body.setup.find((p) => p.product_id === seeded.siteId).items.map((i) => i.key);
    expect(gaps).toEqual(expect.arrayContaining([`setup:${seeded.siteId}:competitors`, `setup:${seeded.siteId}:prompts`, `setup:${seeded.siteId}:listings`]));
    expect(res.body.routine).toHaveLength(ck.ROUTINE.length);
    const snap = await db.prepare('SELECT built_at FROM checkup_snapshots WHERE user_id = ?').get(seeded.userId);
    expect(snap).toBeTruthy();
  });

  it('records a decision, skips a setup item and rejects unknown keys', async () => {
    await client.prepare("INSERT INTO search_updates (id, title, kind, begins_at, ends_at) VALUES ('u2', 'Spam update', 'spam', ?, ?)").run(
      `${addDays(new Date().toISOString().slice(0, 10), -40)}T00:00:00Z`,
      `${addDays(new Date().toISOString().slice(0, 10), -38)}T00:00:00Z`
    );
    let res = await call({ method: 'POST', body: { key: 'update:u2', status: 'done', note: 'No action, no traffic yet' } });
    expect(res.statusCode).toBe(200);
    expect(res.body.updates.find((u) => u.id === 'u2').review).toMatchObject({ status: 'done', note: 'No action, no traffic yet' });

    res = await call({ method: 'POST', body: { key: `setup:${seeded.siteId}:competitors`, status: 'done' } });
    const items = res.body.setup.find((p) => p.product_id === seeded.siteId)?.items.map((i) => i.key) || [];
    expect(items).not.toContain(`setup:${seeded.siteId}:competitors`);

    res = await call({ method: 'POST', body: { key: 'drop table', status: 'done' } });
    expect(res.statusCode).toBe(400);
  });

  it('keeps reviews per user', async () => {
    await call({ method: 'POST', body: { key: 'routine:attention:2099-W01', status: 'done' } });
    const other = await seedUserAndSite(client, { domain: 'other.com' });
    authUser = { userId: other.userId };
    const n = await client.prepare('SELECT COUNT(*) AS n FROM checkup_reviews WHERE user_id = ?').get(other.userId);
    expect(n.n).toBe(0);
  });
});
