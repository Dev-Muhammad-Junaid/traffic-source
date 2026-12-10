import { withAuth } from '@/lib/withAuth';
import { getDb } from '@/lib/db';
import { cleanPlayInput, clearPlayCredentials, gcsList, getPlayCredentials, playAccessToken, savePlayCredentials } from '@/lib/google-play';
import { autoLinkApps, syncAllApps } from '@/lib/app-sync';
import { scheduleBackgroundTask } from '@/lib/background-task';

/** Google Play service account: GET status, POST save (checked against Google first), DELETE. */
export default withAuth(async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const creds = await getPlayCredentials();
      if (!creds) return res.status(200).json({ configured: false });
      return res.status(200).json({ configured: true, email: creds.account.client_email, bucket: creds.bucket });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      const existing = await getPlayCredentials();
      const input = existing && !body.serviceAccount
        ? { account: existing.account, bucket: cleanPlayInput({ serviceAccount: { type: 'service_account', ...existing.account }, bucket: body.bucket }).bucket }
        : cleanPlayInput(body);
      const token = await playAccessToken(input.account);
      let reports = null;
      if (input.bucket) {
        const files = await gcsList(token, input.bucket, 'stats/installs/', 5);
        reports = files.length;
      }
      await savePlayCredentials(input);
      const db = await getDb();
      await autoLinkApps(db, { userId: req.user.userId });
      scheduleBackgroundTask(() => syncAllApps({ userId: req.user.userId, force: true }));
      return res.status(200).json({ ok: true, email: input.account.client_email, bucket: input.bucket, reports });
    }

    if (req.method === 'DELETE') {
      await clearPlayCredentials();
      return res.status(200).json({ ok: true });
    }

    res.setHeader('Allow', 'GET, POST, DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'The Google Play service account was rejected' });
  }
});
