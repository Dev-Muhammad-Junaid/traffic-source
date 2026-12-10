import { getDb } from '@/lib/db';
import { withAuth } from '@/lib/withAuth';
import { parseDateRange, verifySiteOwnership } from '@/lib/analytics';
import { appReport } from '@/lib/app-report';

/** Store data for an iOS or Android product: installs, ratings, proceeds, countries, reviews, vitals. */
export default withAuth(async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const site = await verifySiteOwnership(req.query.siteId, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Site not found' });
  const db = await getDb();
  const range = parseDateRange(req.query);
  return res.status(200).json({ range, kind: site.kind, ...(await appReport(db, site, range)) });
});
