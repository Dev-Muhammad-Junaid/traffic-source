import { withAuth } from '@/lib/withAuth';
import { listProviderStates, clearCooldown, PROVIDERS } from '@/lib/rate-limit';

/**
 * GET → today's API usage and any cooldown per provider.
 * DELETE ?provider=gsc → clear a cooldown by hand (for example after fixing a quota setting).
 */
export default withAuth(async function handler(req, res) {
  if (req.method === 'GET') {
    return res.status(200).json({ providers: await listProviderStates() });
  }
  if (req.method === 'DELETE') {
    const provider = String(req.query.provider || '');
    if (!PROVIDERS[provider]) return res.status(400).json({ error: 'Unknown provider' });
    await clearCooldown(provider);
    return res.status(200).json({ ok: true });
  }
  res.setHeader('Allow', 'GET, DELETE');
  return res.status(405).json({ error: 'Method not allowed' });
});
