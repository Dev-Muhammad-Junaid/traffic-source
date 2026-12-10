import { withAuth } from '@/lib/withAuth';
import { getDb } from '@/lib/db';
import { syncAllApps } from '@/lib/app-sync';

/** Sync one app product now. */
export default withAuth(async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const db = await getDb();
  const site = await db.prepare('SELECT id FROM sites WHERE id = ? AND user_id = ?').get(req.query.id, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Product not found' });
  const result = await syncAllApps({ userId: req.user.userId, siteIds: [Number(site.id)], force: true });
  const link = await db.prepare('SELECT status, last_sync_at, last_error FROM app_links WHERE site_id = ?').get(site.id);
  if (!link) return res.status(400).json({ error: 'This product has no store link yet', result });
  return res.status(link.status === 'error' ? 502 : 200).json({ ...link, result });
});
