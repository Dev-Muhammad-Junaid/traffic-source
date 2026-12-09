import { getDb } from '@/lib/db';
import { withAgentToken } from '@/lib/withAgentToken';
import { agentParams, loadAgentSite, googleSearchSummary, bingSearchSummary } from '@/lib/agent-data';

/** GET /api/agent/search?days=28&limit=25 */
export default withAgentToken(async function handler(req, res) {
  const db = await getDb();
  const site = await loadAgentSite(db, req.agent.siteId);
  const { days, limit } = agentParams(req.query, { defaultDays: 28 });
  const [google, bing] = await Promise.all([
    googleSearchSummary(db, site.id, { days, limit, detail: true }),
    bingSearchSummary(db, site.id, { days, limit, detail: true }),
  ]);
  return res.status(200).json({ site, generated_at: new Date().toISOString(), days, google, bing });
});
