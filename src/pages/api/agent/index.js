import { getDb } from '@/lib/db';
import { withAgentToken } from '@/lib/withAgentToken';
import { loadAgentSite, MAX_DAYS, MAX_LIMIT } from '@/lib/agent-data';

/** GET /api/agent — which site this token reads, and the endpoints it can call. */
export default withAgentToken(async function handler(req, res) {
  const db = await getDb();
  const site = await loadAgentSite(db, req.agent.siteId);
  const gsc = await db.prepare('SELECT status, last_sync_at FROM gsc_site_links WHERE site_id = ?').get(site.id);
  const bing = await db.prepare('SELECT status, last_sync_at FROM bing_site_links WHERE site_id = ?').get(site.id);
  return res.status(200).json({
    site,
    sources: {
      tracker: true,
      google_search_console: gsc ? { linked: true, ...gsc } : { linked: false },
      bing_webmaster: bing ? { linked: true, ...bing } : { linked: false },
    },
    endpoints: {
      '/api/agent/summary': `Traffic, pages, sources, events, conversions and a compact search summary. Params: days (1-${MAX_DAYS}, default 7), limit (1-${MAX_LIMIT}, default 10), exclude_internal (0/1).`,
      '/api/agent/search': `Search Console and Bing detail: queries, pages, opportunities, winners, losers, countries, devices, crawl. Params: days (default 28), limit.`,
    },
    read_only: true,
  });
});
