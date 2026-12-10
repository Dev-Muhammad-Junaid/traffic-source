import { withAuth } from '@/lib/withAuth';
import { deleteGa4Connection } from '@/lib/ga4';

/** Removes the GA4 connection and every site's synced GA4 data. */
export default withAuth(async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'DELETE') return res.status(405).end();
  await deleteGa4Connection(req.user.userId);
  return res.status(200).json({ ok: true });
});
