import { withAuth } from '@/lib/withAuth';
import { getDb } from '@/lib/db';
import { connectionsOverview, unlinkedProperties } from '@/lib/connections';
import { getUserConnection, getDecryptedRefreshToken, refreshAccessToken, listGscProperties } from '@/lib/gsc';
import { getGa4Connection, ga4AccessTokenForUser, listGa4Properties } from '@/lib/ga4';
import { getBingApiKey, listBingSites } from '@/lib/bing';

/**
 * GET: every product with the data source each one is linked to, the
 * accounts behind them, and properties those accounts have that no product
 * uses yet. Each account lookup fails on its own, so one outage does not
 * hide the rest.
 */
export default withAuth(async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const db = await getDb();
  const userId = req.user.userId;
  const overview = await connectionsOverview(db, userId);
  const accounts = {};
  const lists = {};
  const errors = {};

  const gscConn = await getUserConnection(userId);
  accounts.gsc = gscConn ? gscConn.google_email || 'connected' : null;
  if (gscConn) {
    try {
      const token = await refreshAccessToken(getDecryptedRefreshToken(gscConn));
      lists.gscProperties = (await listGscProperties(token)).map((p) => p.siteUrl);
    } catch (err) {
      errors.gsc = err.message;
    }
  }

  const ga4Conn = await getGa4Connection(userId);
  accounts.ga4 = ga4Conn ? ga4Conn.google_email || 'connected' : null;
  if (ga4Conn) {
    try {
      lists.ga4Properties = await listGa4Properties(await ga4AccessTokenForUser(userId));
    } catch (err) {
      errors.ga4 = err.message;
    }
  }

  accounts.bing = (await getBingApiKey()) ? 'API key saved' : null;
  if (accounts.bing) {
    try {
      lists.bingSites = (await listBingSites()).filter((s) => s.IsVerified).map((s) => s.Url);
    } catch (err) {
      errors.bing = err.message;
    }
  }

  return res.status(200).json({
    products: overview.products,
    missing: overview.missing,
    accounts,
    unlinked: unlinkedProperties(lists, overview.used, overview.chrome),
    errors,
  });
});
