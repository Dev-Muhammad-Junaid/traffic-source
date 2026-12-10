import { withAuth } from '@/lib/withAuth';
import { verifySiteOwnership } from '@/lib/analytics';
import { getGa4Connection, linkGa4Property, normalizePropertyId, unlinkGa4Site } from '@/lib/ga4';
import { syncGa4Site } from '@/lib/ga4-sync';
import { scheduleBackgroundTask } from '@/lib/background-task';

/**
 * POST { propertyId, propertyName } → link and start a 90-day backfill.
 * DELETE → unlink and delete this site's GA4 data.
 */
export default withAuth(async function handler(req, res) {
  const site = await verifySiteOwnership(req.query.id, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Site not found' });

  if (req.method === 'DELETE') {
    await unlinkGa4Site(site.id);
    return res.status(200).json({ ok: true });
  }
  if (req.method !== 'POST') return res.status(405).end();

  const propertyId = normalizePropertyId(req.body?.propertyId);
  if (!propertyId) return res.status(400).json({ error: 'A GA4 property id is required' });
  if (!(await getGa4Connection(req.user.userId))) {
    return res.status(400).json({ error: 'Connect Google Analytics in Settings → Integrations first.' });
  }
  await linkGa4Property(site.id, propertyId, typeof req.body?.propertyName === 'string' ? req.body.propertyName.slice(0, 200) : null);
  scheduleBackgroundTask(() => syncGa4Site(site.id, { backfill: true }));
  return res.status(200).json({ ok: true, message: 'GA4 property linked. Backfill started.' });
});
