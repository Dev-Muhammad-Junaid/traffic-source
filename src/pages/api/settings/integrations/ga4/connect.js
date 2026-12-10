import crypto from 'crypto';
import { withAuth } from '@/lib/withAuth';
import { getGscCredentials, getRedirectUri } from '@/lib/gsc';
import { buildGa4AuthUrl, GA4_STATE_PREFIX, GA4_STATE_COOKIE } from '@/lib/ga4';

/** GET → { url } to Google's consent screen with the analytics.readonly scope. */
export default withAuth(async function handler(req, res) {
  const { clientId } = await getGscCredentials();
  if (!clientId) return res.status(400).json({ error: 'Add Google OAuth credentials first (Search Console card, step 2).' });
  const state = `${GA4_STATE_PREFIX}${crypto.randomBytes(16).toString('hex')}.${req.user.userId}`;
  res.setHeader('Set-Cookie', `${GA4_STATE_COOKIE}=${state}; HttpOnly; Path=/; Max-Age=600; SameSite=Lax`);
  return res.status(200).json({ url: buildGa4AuthUrl({ clientId, redirectUri: getRedirectUri(req), state }) });
});
