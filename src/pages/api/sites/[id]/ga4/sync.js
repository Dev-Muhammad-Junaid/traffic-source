import { withAuth } from '@/lib/withAuth';
import { verifySiteOwnership } from '@/lib/analytics';
import { syncGa4Site } from '@/lib/ga4-sync';

/** POST → sync this site's GA4 data now and return the result. */
export default withAuth(async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const site = await verifySiteOwnership(req.query.id, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Site not found' });
  const result = await syncGa4Site(site.id, { backfill: req.body?.backfill === true });
  return res.status(result.error ? 502 : 200).json(result);
});
