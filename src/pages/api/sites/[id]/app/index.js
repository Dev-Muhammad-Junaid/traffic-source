import { withAuth } from '@/lib/withAuth';
import { getDb } from '@/lib/db';
import { appRefFor, parseAppStoreId, parsePlayPackage, storeForKind } from '@/lib/app-data';
import { autoLinkApps } from '@/lib/app-sync';
import { getAppStoreCredentials } from '@/lib/app-store';
import { getPlayCredentials } from '@/lib/google-play';

async function view(db, site) {
  const link = await db.prepare('SELECT * FROM app_links WHERE site_id = ?').get(site.id);
  const store = storeForKind(site.kind);
  const connected = store === 'app_store' ? Boolean(await getAppStoreCredentials()) : Boolean(await getPlayCredentials());
  return {
    store,
    connected,
    detected: appRefFor(site.kind, site.domain),
    link: link
      ? { appRef: link.app_ref, appName: link.app_name, status: link.status, lastSyncAt: link.last_sync_at, lastError: link.last_error }
      : null,
  };
}

/** The store link of an iOS or Android product. GET status; PUT { appRef } to change which app it reads. */
export default withAuth(async function handler(req, res) {
  const db = await getDb();
  const site = await db.prepare('SELECT * FROM sites WHERE id = ? AND user_id = ?').get(req.query.id, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Product not found' });
  const store = storeForKind(site.kind);
  if (!store) return res.status(400).json({ error: 'Only iOS and Android app products have a store link' });

  if (req.method === 'GET') {
    await autoLinkApps(db, { userId: req.user.userId });
    return res.status(200).json(await view(db, site));
  }

  if (req.method === 'PUT') {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const ref = store === 'app_store' ? parseAppStoreId(body.appRef) : parsePlayPackage(body.appRef);
    if (!ref) {
      return res.status(400).json({
        error: store === 'app_store' ? 'Enter the App Store link or the numeric Apple ID, like 6833135509' : 'Enter the package name, like com.example.app',
      });
    }
    await db
      .prepare(
        `INSERT INTO app_links (site_id, store, app_ref) VALUES (?, ?, ?)
         ON CONFLICT(site_id) DO UPDATE SET store = excluded.store, app_ref = excluded.app_ref, app_name = NULL,
           status = 'active', last_error = NULL, last_sync_at = NULL`
      )
      .run(site.id, store, ref);
    return res.status(200).json(await view(db, site));
  }

  res.setHeader('Allow', 'GET, PUT');
  return res.status(405).json({ error: 'Method not allowed' });
});
