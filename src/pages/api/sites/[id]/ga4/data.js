import { withAuth } from '@/lib/withAuth';
import { getDb } from '@/lib/db';
import { verifySiteOwnership } from '@/lib/analytics';
import { getGa4Connection, getGa4Link } from '@/lib/ga4';
import { ga4Summary } from '@/lib/agent-data';

const PERIOD_DAYS = { '24h': 7, '7d': 7, '30d': 30, '90d': 90, '12m': 90 };

/** GET ?period=30d → connection/link state, and the GA4 summary when linked. */
export default withAuth(async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  const site = await verifySiteOwnership(req.query.id, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Site not found' });

  const conn = await getGa4Connection(req.user.userId);
  if (!conn) return res.status(200).json({ site, connected: false, linked: false });
  const link = await getGa4Link(site.id);
  if (!link) return res.status(200).json({ site, connected: true, email: conn.google_email, linked: false });

  const db = await getDb();
  const days = PERIOD_DAYS[req.query.period] || 30;
  const summary = await ga4Summary(db, site.id, { days, limit: 25, detail: true });
  return res.status(200).json({ site, connected: true, email: conn.google_email, linked: true, ...summary });
});
