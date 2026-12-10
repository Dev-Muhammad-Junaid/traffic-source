import { getDb } from '@/lib/db';
import { withAgentToken } from '@/lib/withAgentToken';
import { agentParams, loadAgentSite } from '@/lib/agent-data';
import { agentApp } from '@/lib/app-report';

/** GET /api/agent/app?days=28&limit=25 — iOS and Android app products only. */
export default withAgentToken(async function handler(req, res) {
  const db = await getDb();
  const site = await loadAgentSite(db, req.agent.siteId);
  const { days, limit, now } = agentParams(req.query, { defaultDays: 28 });
  const app = await agentApp(db, site, { days, limit, now });
  if (!app) return res.status(404).json({ error: 'Store data exists only for iOS and Android app products', kind: site.kind });
  return res.status(200).json({ site, generated_at: new Date().toISOString(), days, app });
});
