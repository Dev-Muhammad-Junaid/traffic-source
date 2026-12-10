import { getDb } from '@/lib/db';
import { withAgentToken } from '@/lib/withAgentToken';
import { agentParams, loadAgentSite, googleSearchSummary, bingSearchSummary } from '@/lib/agent-data';

/** GET /api/agent/search?days=28&limit=25 */
export default withAgentToken(async function handler(req, res) {
  const db = await getDb();
  const site = await loadAgentSite(db, req.agent.siteId);
  const { days, limit, now } = agentParams(req.query, { defaultDays: 28 });
  // Sequential on purpose: parallel D1 statements can fail on Workers.
  const google = await googleSearchSummary(db, site.id, { days, limit, detail: true, now });
  const bing = await bingSearchSummary(db, site.id, { days, limit, detail: true, now });
  return res.status(200).json({ site, generated_at: new Date().toISOString(), days, google, bing });
});
