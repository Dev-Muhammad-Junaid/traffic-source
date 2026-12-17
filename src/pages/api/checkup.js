import { withAuth } from '@/lib/withAuth';
import { getDb } from '@/lib/db';
import { getCheckup, saveReview } from '@/lib/checkup';

/**
 * GET: the Checkup (?refresh=1 rebuilds it now instead of using the copy from
 * the last few hours). POST { key, status: done|snoozed|open, note?, days? }
 * records a review, then returns the updated Checkup.
 */
export default withAuth(async function handler(req, res) {
  const db = await getDb();
  const userId = req.user.userId;
  if (req.method === 'GET') {
    const data = await getCheckup(db, userId, { refresh: req.query.refresh === '1' });
    return res.status(200).json(data);
  }
  if (req.method === 'POST') {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    try {
      await saveReview(db, userId, body);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
    return res.status(200).json(await getCheckup(db, userId));
  }
  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'Method not allowed' });
});
