import { withAuth } from '@/lib/withAuth';
import { getDb } from '@/lib/db';
import { setupChecklist, checkInstall } from '@/lib/setup';

/**
 * A product's setup checklist. GET: the steps and what is done.
 * POST: look for the tracking snippet on the product's website now (websites only).
 */
export default withAuth(async function handler(req, res) {
  const db = await getDb();
  const site = await db.prepare('SELECT * FROM sites WHERE id = ? AND user_id = ?').get(req.query.id, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Product not found' });

  if (req.method === 'GET') return res.status(200).json(await setupChecklist(db, site));

  if (req.method === 'POST') {
    if ((site.kind || 'website') !== 'website') return res.status(400).json({ error: 'Only websites have a snippet to check' });
    const check = await checkInstall(site, { appUrl: process.env.NEXT_PUBLIC_APP_URL || '' });
    return res.status(200).json({ check, ...(await setupChecklist(db, site)) });
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'Method not allowed' });
});
