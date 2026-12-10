import { getDb } from '@/lib/db';
import { withAuth } from '@/lib/withAuth';
import { parseDateRange, verifySiteOwnership } from '@/lib/analytics';
import { calReport } from '@/lib/cal-report';

/** Clicks on the booking short link and the bookings Cal.com reported. */
export default withAuth(async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const site = await verifySiteOwnership(req.query.siteId, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Site not found' });

  const db = await getDb();
  const range = parseDateRange(req.query);
  const link = await db.prepare('SELECT slug, last_event_at, last_error FROM cal_links WHERE site_id = ?').get(site.id);
  const report = await calReport(db, site.id, range);

  return res.status(200).json({
    range,
    link: link ? { slug: link.slug, lastEventAt: link.last_event_at, lastError: link.last_error } : null,
    ...report,
  });
});
