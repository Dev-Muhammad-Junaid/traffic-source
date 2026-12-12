import { withAuth } from '@/lib/withAuth';
import { getDb } from '@/lib/db';
import { parseStoreRef, storesForKind, STORE_LABELS } from '@/lib/app-data';
import { autoLinkApps } from '@/lib/app-sync';
import { getAppStoreCredentials } from '@/lib/app-store';
import { getPlayCredentials } from '@/lib/google-play';

const REF_HINTS = {
  app_store: 'Enter the App Store link or the numeric Apple ID, like 6833135509',
  google_play: 'Enter the package name, like com.example.app',
  chrome_web_store: 'Enter the Chrome Web Store link or the 32-letter extension ID',
};

async function connectedFor(store) {
  if (store === 'app_store') return Boolean(await getAppStoreCredentials());
  if (store === 'google_play') return Boolean(await getPlayCredentials());
  return true; // Chrome Web Store listings are public.
}

const linkView = (l) =>
  l ? { appRef: l.app_ref, appName: l.app_name, status: l.status, lastSyncAt: l.last_sync_at, lastError: l.last_error } : null;

async function view(db, site) {
  const rows = await db.prepare('SELECT * FROM app_links WHERE site_id = ?').all(site.id);
  const stores = [];
  for (const store of storesForKind(site.kind)) {
    stores.push({
      store,
      label: STORE_LABELS[store],
      connected: await connectedFor(store),
      detected: parseStoreRef(store, site.domain),
      link: linkView(rows.find((r) => r.store === store)),
    });
  }
  // iOS and Android products have one store: its fields are also at the top level.
  const only = stores.length === 1 ? stores[0] : null;
  return { store: only?.store || null, connected: only?.connected ?? null, detected: only?.detected ?? null, link: only?.link ?? null, stores };
}

/**
 * The store links of an app or extension product.
 * GET: every store it can list on and its sync state.
 * PUT { store?, appRef }: set which listing a store reads (store defaults to the kind's only store).
 * DELETE ?store=: remove a listing (an extension that is not on that store).
 */
export default withAuth(async function handler(req, res) {
  const db = await getDb();
  const site = await db.prepare('SELECT * FROM sites WHERE id = ? AND user_id = ?').get(req.query.id, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Product not found' });
  const allowed = storesForKind(site.kind);
  if (!allowed.length) return res.status(400).json({ error: 'Only app and browser extension products have store links' });

  // Links readable from the product's address are made before anything else.
  await autoLinkApps(db, { userId: req.user.userId });

  if (req.method === 'GET') return res.status(200).json(await view(db, site));

  if (req.method === 'PUT') {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const store = body.store || (allowed.length === 1 ? allowed[0] : null);
    if (!allowed.includes(store)) return res.status(400).json({ error: `Choose a store: ${allowed.join(', ')}` });
    const ref = parseStoreRef(store, body.appRef);
    if (!ref) return res.status(400).json({ error: REF_HINTS[store] });
    await db
      .prepare(
        `INSERT INTO app_links (site_id, store, app_ref) VALUES (?, ?, ?)
         ON CONFLICT(site_id, store) DO UPDATE SET app_ref = excluded.app_ref, app_name = NULL,
           status = 'active', last_error = NULL, last_sync_at = NULL`
      )
      .run(site.id, store, ref);
    return res.status(200).json(await view(db, site));
  }

  if (req.method === 'DELETE') {
    const store = String(req.query.store || '');
    if (!allowed.includes(store)) return res.status(400).json({ error: 'Unknown store' });
    await db.prepare('DELETE FROM app_links WHERE site_id = ? AND store = ?').run(site.id, store);
    // Its numbers go too, so the Store tab doesn't show a listing that's gone.
    for (const table of ['app_daily', 'app_daily_countries', 'app_proceeds']) {
      await db.prepare(`DELETE FROM ${table} WHERE site_id = ? AND store = ?`).run(site.id, store);
    }
    await db.prepare('DELETE FROM app_reviews WHERE site_id = ? AND store = ?').run(site.id, store);
    return res.status(200).json(await view(db, site));
  }

  res.setHeader('Allow', 'GET, PUT, DELETE');
  return res.status(405).json({ error: 'Method not allowed' });
});
