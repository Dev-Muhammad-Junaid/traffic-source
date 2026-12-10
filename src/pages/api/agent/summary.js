import { getDb } from '@/lib/db';
import { withAgentToken } from '@/lib/withAgentToken';
import { wantsExcludeInternal } from '@/lib/session-filters';
import {
  agentParams,
  loadAgentSite,
  trafficSummary,
  googleSearchSummary,
  bingSearchSummary,
  ga4Summary,
} from '@/lib/agent-data';

/** GET /api/agent/summary?days=7&limit=10 */
export default withAgentToken(async function handler(req, res) {
  const db = await getDb();
  const site = await loadAgentSite(db, req.agent.siteId);
  const { days, limit } = agentParams(req.query);
  const excludeInternal = wantsExcludeInternal(req.query, site.id);
  const searchLimit = Math.min(limit, 5);

  // Sequential on purpose: parallel D1 statements can fail on Workers.
  const traffic = await trafficSummary(db, site.id, { days, limit, excludeInternal });
  const google = await googleSearchSummary(db, site.id, { days, limit: searchLimit });
  const bing = await bingSearchSummary(db, site.id, { days, limit: searchLimit });
  const ga4 = await ga4Summary(db, site.id, { days, limit: searchLimit });

  return res.status(200).json({
    site,
    generated_at: new Date().toISOString(),
    days,
    internal_traffic_excluded: excludeInternal,
    traffic,
    search: { google, bing },
    ga4,
  });
});
