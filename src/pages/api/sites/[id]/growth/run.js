import { withAuth } from '@/lib/withAuth';
import { getDb } from '@/lib/db';
import { getGrowthKeys } from '@/lib/ai-visibility';
import { runChecksStep, runLinksStep, runIndexStep, runPairsStep, backfillTotals, syncSearchUpdates } from '@/lib/growth-sync';
import { getUserConnection, getDecryptedRefreshToken, refreshAccessToken } from '@/lib/gsc';

/**
 * POST { step } runs one Growth step for this product now and waits for it:
 * checks (site checks and PageSpeed), search (query pages, update history and
 * a batch of index inspections), links (backlinks and authority).
 */
export default withAuth(async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const db = await getDb();
  const site = await db.prepare('SELECT id, user_id, name, domain, kind FROM sites WHERE id = ? AND user_id = ?').get(req.query.id, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Product not found' });
  if ((site.kind || 'website') !== 'website') return res.status(400).json({ error: 'These checks are for websites' });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const keys = await getGrowthKeys();
  const stamp = (col, err = null) =>
    db.prepare(`UPDATE growth_settings SET ${col} = datetime('now'), last_error = ? WHERE site_id = ?`).run(err, site.id);

  try {
    if (body.step === 'checks') {
      const { check, sitemapUrls } = await runChecksStep(db, site, keys);
      await stamp('checks_at');
      const gsc = await token(db, site);
      if (gsc) await runIndexStep(db, site, gsc, { sitemapUrls, limit: 0 });
      return res.status(200).json({ ok: true, findings: check.findings.length, sitemap: sitemapUrls.length });
    }
    if (body.step === 'search') {
      const gsc = await token(db, site);
      if (!gsc) return res.status(400).json({ error: 'Link Search Console for this product first.' });
      await syncSearchUpdates(db).catch(() => {});
      await runPairsStep(db, site, gsc);
      await backfillTotals(db, site, gsc);
      await stamp('pairs_at');
      const r = await runIndexStep(db, site, gsc, { limit: 25, deadline: Date.now() + 45000 });
      return res.status(200).json({ ok: true, inspected: r.inspected });
    }
    if (body.step === 'links') {
      const r = await runLinksStep(db, site, keys, { deadline: Date.now() + 45000 });
      await stamp('links_at', r.notes.join('; ') || null);
      return res.status(200).json({ ok: true, notes: r.notes });
    }
    return res.status(400).json({ error: 'Unknown step' });
  } catch (err) {
    return res.status(502).json({ error: err.message || 'The run failed' });
  }
});

async function token(db, site) {
  const link = await db.prepare('SELECT gsc_property FROM gsc_site_links WHERE site_id = ?').get(site.id);
  if (!link) return null;
  const conn = await getUserConnection(site.user_id);
  if (!conn) return null;
  return { property: link.gsc_property, accessToken: await refreshAccessToken(getDecryptedRefreshToken(conn)) };
}
