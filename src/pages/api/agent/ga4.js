import { getDb } from '@/lib/db';
import { withAgentToken } from '@/lib/withAgentToken';
import { agentParams, loadAgentSite, ga4Summary } from '@/lib/agent-data';

/** GET /api/agent/ga4?days=28&limit=25 */
export default withAgentToken(async function handler(req, res) {
  const db = await getDb();
  const site = await loadAgentSite(db, req.agent.siteId);
  const { days, limit, now } = agentParams(req.query, { defaultDays: 28 });
  const ga4 = await ga4Summary(db, site.id, { days, limit, detail: true, now });
  return res.status(200).json({ site, generated_at: new Date().toISOString(), days, ga4 });
});
