import { withAuth } from '@/lib/withAuth';
import { verifySiteOwnership } from '@/lib/analytics';
import { createAgentToken, listAgentTokens } from '@/lib/agent-tokens';

/**
 * GET  /api/sites/:id/agent-tokens  → { tokens: [...] } (no secrets)
 * POST /api/sites/:id/agent-tokens  { name } → { token, record }; the plain token is shown once.
 */
export default withAuth(async function handler(req, res) {
  const site = await verifySiteOwnership(req.query.id, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Site not found' });

  if (req.method === 'GET') {
    return res.status(200).json({ tokens: await listAgentTokens(site.id) });
  }
  if (req.method === 'POST') {
    const name = typeof req.body?.name === 'string' ? req.body.name : '';
    const { token, record } = await createAgentToken({ siteId: site.id, userId: req.user.userId, name });
    res.setHeader('Cache-Control', 'no-store');
    return res.status(201).json({ token, record });
  }
  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'Method not allowed' });
});
