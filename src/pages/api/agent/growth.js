import { getDb } from '@/lib/db';
import { withAgentToken } from '@/lib/withAgentToken';
import { loadAgentSite } from '@/lib/agent-data';
import { growthReport } from '@/lib/growth-report';

/** GET /api/agent/growth: SEO, AEO and GEO growth for this product (fixed 28-day windows). */
export default withAgentToken(async function handler(req, res) {
  const db = await getDb();
  const site = await loadAgentSite(db, req.agent.siteId);
  const r = await growthReport(db, { ...site, user_id: null });
  const trimAnswers = (prompts) => prompts.map((p) => ({ ...p, answers: p.answers.map(({ answer, ...rest }) => rest) }));
  return res.status(200).json({
    site: r.site,
    generated_at: new Date().toISOString(),
    summary: r.digest,
    sources: r.sources,
    search: r.search && { ...r.search, series: undefined },
    index: r.index,
    checks: r.checks && { date: r.checks.date, findings: r.checks.findings, speed: r.checks.speed, robots: r.checks.robots },
    ai: r.ai && { ...r.ai, prompts: trimAnswers(r.ai.prompts) },
    links: r.links,
  });
});
