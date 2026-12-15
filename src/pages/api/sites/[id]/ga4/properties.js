import { withAuth } from '@/lib/withAuth';
import { verifySiteOwnership } from '@/lib/analytics';
import { ga4AccessTokenForUser, ga4MatchToken, listGa4Properties } from '@/lib/ga4';
import { getDb } from '@/lib/db';
import { chromeProductNames, ga4DisplayName } from '@/lib/connections';

/** GET → GA4 properties the connected account can read, the likely match for this product first. */
export default withAuth(async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  const site = await verifySiteOwnership(req.query.id, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Site not found' });
  try {
    const token = await ga4AccessTokenForUser(req.user.userId);
    const label = ga4MatchToken(site);
    // Chrome Web Store properties are named by extension ID; show the product name.
    const chrome = await chromeProductNames(await getDb(), req.user.userId);
    const properties = (await listGa4Properties(token))
      .map((p) => ({ ...p, suggested: !!label && String(p.name).toLowerCase().includes(label), name: ga4DisplayName(p.name, chrome) }))
      .sort((a, b) => Number(b.suggested) - Number(a.suggested) || a.name.localeCompare(b.name));
    return res.status(200).json({ properties });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});
