import { withAuth } from '@/lib/withAuth';
import { getGa4Connection } from '@/lib/ga4';
import { isGscConfigured } from '@/lib/gsc';

export default withAuth(async function handler(req, res) {
  const configured = await isGscConfigured();
  const conn = await getGa4Connection(req.user.userId);
  if (!conn) return res.status(200).json({ configured, connected: false });
  return res.status(200).json({
    configured,
    connected: true,
    email: conn.google_email,
    connectedAt: conn.connected_at,
    lastError: conn.last_error,
  });
});
