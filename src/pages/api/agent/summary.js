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
import { agentBookings } from '@/lib/cal-report';
import { agentApp } from '@/lib/app-report';

/** GET /api/agent/summary?days=7&limit=10 */
export default withAgentToken(async function handler(req, res) {
  const db = await getDb();
  const site = await loadAgentSite(db, req.agent.siteId);
  const { days, limit, now, filters } = agentParams(req.query);
  const excludeInternal = wantsExcludeInternal(req.query, site.id);
  const searchLimit = Math.min(limit, 5);

  // Sequential on purpose: parallel D1 statements can fail on Workers.
  const traffic = await trafficSummary(db, site.id, { days, limit, excludeInternal, now, filters });
  // Search and GA4 data come from those platforms, so session filters don't apply to them.
  const google = await googleSearchSummary(db, site.id, { days, limit: searchLimit, now });
  const bing = await bingSearchSummary(db, site.id, { days, limit: searchLimit, now });
  const ga4 = await ga4Summary(db, site.id, { days, limit: searchLimit, now });
  const bookings = await agentBookings(db, site, { days, limit: searchLimit, now });
  const app = await agentApp(db, site, { days, limit: searchLimit, now });

  return res.status(200).json({
    site,
    generated_at: new Date().toISOString(),
    days,
    internal_traffic_excluded: excludeInternal,
    filters,
    traffic,
    search: { google, bing },
    ga4,
    ...(bookings ? { bookings } : {}),
    ...(app ? { app } : {}),
  });
});
