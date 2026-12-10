import { withAuth } from '@/lib/withAuth';
import { verifySiteOwnership } from '@/lib/analytics';
import { revokeAgentToken } from '@/lib/agent-tokens';

/** DELETE /api/sites/:id/agent-tokens/:tokenId — revoke (kept for the audit trail). */
export default withAuth(async function handler(req, res) {
  if (req.method !== 'DELETE') {
    res.setHeader('Allow', 'DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const site = await verifySiteOwnership(req.query.id, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Site not found' });
  const revoked = await revokeAgentToken(site.id, req.query.tokenId);
  if (!revoked) return res.status(404).json({ error: 'Token not found or already revoked' });
  return res.status(200).json({ revoked: true });
});
