import { withAuth } from '@/lib/withAuth';
import { exchangeCodeForTokens, fetchUserEmail, saveUserConnection, getRedirectUri } from '@/lib/gsc';
import { isGa4State, saveGa4Connection, GA4_STATE_COOKIE } from '@/lib/ga4';

/**
 * One redirect URI serves both Google connections. The OAuth state says which:
 * "ga4.<nonce>.<userId>" is Google Analytics (cookie ga4_state), anything else is
 * Search Console (cookie gsc_state).
 */
function readCookie(req, name) {
  const cookie = (req.headers.cookie || '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${name}=`));
  return cookie ? cookie.slice(name.length + 1) : null;
}

export default withAuth(async function handler(req, res) {
  const { code, state, error } = req.query;
  const ga4 = isGa4State(state);
  const cookieName = ga4 ? GA4_STATE_COOKIE : 'gsc_state';
  const cookieState = readCookie(req, cookieName);

  if (error) return redirectErr(res, `Google returned error: ${error}`);
  if (!code || !state || state !== cookieState) return redirectErr(res, 'Invalid OAuth state');

  const userId = parseInt(state.split('.').pop(), 10);
  if (userId !== req.user.userId) return redirectErr(res, 'User mismatch');

  try {
    const tokens = await exchangeCodeForTokens({ code, redirectUri: getRedirectUri(req) });
    if (!tokens.refresh_token) {
      return redirectErr(res, 'No refresh token returned. Revoke the app in your Google account and try again.');
    }
    const email = await fetchUserEmail(tokens.access_token);
    if (ga4) {
      await saveGa4Connection({ userId, refreshToken: tokens.refresh_token, googleEmail: email });
    } else {
      await saveUserConnection({ userId, refreshToken: tokens.refresh_token, googleEmail: email });
    }
    res.setHeader('Set-Cookie', `${cookieName}=; HttpOnly; Path=/; Max-Age=0`);
    res.redirect(`/settings?tab=integrations&connected=${ga4 ? 'ga4' : '1'}`);
  } catch (err) {
    return redirectErr(res, err.message);
  }
});

function redirectErr(res, msg) {
  res.redirect(`/settings?tab=integrations&error=${encodeURIComponent(msg)}`);
}
