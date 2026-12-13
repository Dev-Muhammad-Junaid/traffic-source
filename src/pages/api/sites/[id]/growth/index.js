import { withAuth } from '@/lib/withAuth';
import { getDb } from '@/lib/db';
import { growthReport } from '@/lib/growth-report';
import { getGrowthSettings } from '@/lib/growth-sync';
import { parseTerms, parseCompetitors } from '@/lib/growth-search';

/** GET the Growth report; PUT brand terms and competitors. */
export default withAuth(async function handler(req, res) {
  const db = await getDb();
  const site = await db.prepare('SELECT id, user_id, name, domain, kind FROM sites WHERE id = ? AND user_id = ?').get(req.query.id, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Product not found' });

  if (req.method === 'GET') {
    return res.status(200).json(await growthReport(db, site));
  }

  if (req.method === 'PUT') {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    await getGrowthSettings(db, site);
    const terms = parseTerms(String(body.brand_terms ?? '').slice(0, 2000)).join(', ');
    const competitors = parseCompetitors(String(body.competitors ?? '').slice(0, 4000))
      .slice(0, 30)
      .map((c) => (c.domain ? `${c.name} | ${c.domain}` : c.name))
      .join('\n');
    await db
      .prepare("UPDATE growth_settings SET brand_terms = ?, competitors = ?, updated_at = datetime('now') WHERE site_id = ?")
      .run(terms, competitors, site.id);
    return res.status(200).json({ ok: true, brand_terms: terms, competitors });
  }

  res.setHeader('Allow', 'GET, PUT');
  return res.status(405).json({ error: 'Method not allowed' });
});
