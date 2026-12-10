import { withAuth } from '@/lib/withAuth';
import { getDb } from '@/lib/db';
import {
  appStoreToken,
  cleanAppStoreInput,
  clearAppStoreCredentials,
  getAppStoreCredentials,
  listAppStoreApps,
  saveAppStoreCredentials,
} from '@/lib/app-store';
import { autoLinkApps, syncAllApps } from '@/lib/app-sync';
import { scheduleBackgroundTask } from '@/lib/background-task';

const mask = (s) => (s && s.length > 8 ? `${s.slice(0, 4)}…${s.slice(-4)}` : '••••');

/** App Store Connect API key: GET status, POST save (checked against Apple first), DELETE. */
export default withAuth(async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const creds = await getAppStoreCredentials();
      if (!creds) return res.status(200).json({ configured: false });
      return res.status(200).json({
        configured: true,
        issuerId: mask(creds.issuerId),
        keyId: creds.keyId,
        vendorNumber: creds.vendorNumber,
      });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      const existing = await getAppStoreCredentials();
      // Changing only the vendor number keeps the saved key.
      const input =
        existing && !body.privateKey && !body.issuerId && !body.keyId
          ? { ...existing, vendorNumber: cleanAppStoreInput({ ...existing, vendorNumber: body.vendorNumber }).vendorNumber }
          : cleanAppStoreInput(body);
      const token = await appStoreToken(input);
      const apps = await listAppStoreApps(token);
      await saveAppStoreCredentials(input);
      const db = await getDb();
      await autoLinkApps(db, { userId: req.user.userId });
      scheduleBackgroundTask(() => syncAllApps({ userId: req.user.userId, force: true }));
      return res.status(200).json({ ok: true, apps: apps.map((a) => ({ id: a.id, name: a.name, bundleId: a.bundleId })) });
    }

    if (req.method === 'DELETE') {
      await clearAppStoreCredentials();
      return res.status(200).json({ ok: true });
    }

    res.setHeader('Allow', 'GET, POST, DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'The App Store Connect key was rejected' });
  }
});
