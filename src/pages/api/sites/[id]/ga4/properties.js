import { withAuth } from '@/lib/withAuth';
import { verifySiteOwnership } from '@/lib/analytics';
import { ga4AccessTokenForUser, listGa4Properties } from '@/lib/ga4';
import { hostOf } from '@/lib/bing';

/** GET → GA4 properties the connected account can read, best domain match first. */
export default withAuth(async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  const site = await verifySiteOwnership(req.query.id, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Site not found' });
  try {
    const token = await ga4AccessTokenForUser(req.user.userId);
    const host = hostOf(site.domain);
    const label = host.split('.')[0];
    const properties = (await listGa4Properties(token))
      .map((p) => ({ ...p, suggested: !!label && String(p.name).toLowerCase().includes(label) }))
      .sort((a, b) => Number(b.suggested) - Number(a.suggested) || a.name.localeCompare(b.name));
    return res.status(200).json({ properties });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});
