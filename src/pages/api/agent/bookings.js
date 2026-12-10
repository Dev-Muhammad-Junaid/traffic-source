import { getDb } from '@/lib/db';
import { withAgentToken } from '@/lib/withAgentToken';
import { agentParams, loadAgentSite } from '@/lib/agent-data';
import { agentBookings } from '@/lib/cal-report';

/** GET /api/agent/bookings?days=28&limit=25 — Cal.com link products only. */
export default withAgentToken(async function handler(req, res) {
  const db = await getDb();
  const site = await loadAgentSite(db, req.agent.siteId);
  if (site.kind !== 'cal_link') {
    return res.status(404).json({ error: 'Bookings exist only for Cal.com link products', kind: site.kind });
  }
  const { days, limit, now } = agentParams(req.query, { defaultDays: 28 });
  const bookings = await agentBookings(db, site, { days, limit, now });
  return res.status(200).json({ site, generated_at: new Date().toISOString(), days, bookings });
});
