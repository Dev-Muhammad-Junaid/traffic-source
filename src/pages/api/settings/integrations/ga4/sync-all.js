import { withAuth } from '@/lib/withAuth';
import { getDb } from '@/lib/db';
import { getGa4Connection } from '@/lib/ga4';
import { syncAllGa4 } from '@/lib/ga4-sync';
import { scheduleBackgroundTask } from '@/lib/background-task';

/** POST: resync every GA4-linked site of the signed-in user in the background. */
export default withAuth(async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!(await getGa4Connection(req.user.userId))) {
    return res.status(400).json({ error: 'Google Analytics is not connected.' });
  }
  const db = await getDb();
  const sites = await db
    .prepare(
      `SELECT s.id, s.name FROM sites s INNER JOIN ga4_site_links l ON l.site_id = s.id
       WHERE s.user_id = ? ORDER BY s.name`
    )
    .all(req.user.userId);
  if (!sites.length) return res.status(400).json({ error: 'No sites are linked to GA4 yet.' });
  scheduleBackgroundTask(() => syncAllGa4({ userId: req.user.userId, force: true }));
  return res.status(200).json({ ok: true, message: `GA4 sync started for ${sites.length} site${sites.length === 1 ? '' : 's'}.` });
});
