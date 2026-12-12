import { withAuth } from '@/lib/withAuth';
import { getDb } from '@/lib/db';
import { syncAllApps } from '@/lib/app-sync';

/** Sync one app or extension product now, every store it lists on. */
export default withAuth(async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const db = await getDb();
  const site = await db.prepare('SELECT id FROM sites WHERE id = ? AND user_id = ?').get(req.query.id, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Product not found' });
  const result = await syncAllApps({ userId: req.user.userId, siteIds: [Number(site.id)], force: true });
  const links = await db.prepare('SELECT store, status, last_sync_at, last_error FROM app_links WHERE site_id = ? ORDER BY store').all(site.id);
  if (!links.length) return res.status(400).json({ error: 'This product has no store link yet', result });
  const failed = links.filter((l) => l.status === 'error');
  // Single-store fields kept at the top level for the iOS / Android settings card.
  const first = failed[0] || links[0];
  return res.status(failed.length === links.length ? 502 : 200).json({ ...first, links, result });
});
