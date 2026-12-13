import { withAuth } from '@/lib/withAuth';
import { getDb } from '@/lib/db';
import { runListingsStep } from '@/lib/growth-sync';

const STATUSES = ['todo', 'submitted', 'live'];

function cleanUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Listings and profiles that link to a product. POST adds { name, url, status };
 * PUT { id, name?, url?, status? }; DELETE ?listingId=; POST { check: true }
 * checks every listing now for a live link.
 */
export default withAuth(async function handler(req, res) {
  const db = await getDb();
  const site = await db.prepare('SELECT id, user_id, name, domain, kind FROM sites WHERE id = ? AND user_id = ?').get(req.query.id, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Product not found' });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

  if (req.method === 'POST' && body.check) {
    const checked = await runListingsStep(db, site, { force: true, deadline: Date.now() + 60000 });
    return res.status(200).json({ ok: true, checked });
  }

  if (req.method === 'POST') {
    const name = String(body.name || '').trim().slice(0, 120);
    if (!name) return res.status(400).json({ error: 'Give the listing a name' });
    const url = cleanUrl(body.url);
    if (body.url && !url) return res.status(400).json({ error: 'That link is not a web address' });
    const status = STATUSES.includes(body.status) ? body.status : url ? 'submitted' : 'todo';
    const count = await db.prepare('SELECT COUNT(*) AS n FROM listings WHERE site_id = ?').get(site.id);
    if ((count?.n || 0) >= 100) return res.status(400).json({ error: 'A product can keep up to 100 listings.' });
    await db.prepare('INSERT INTO listings (site_id, name, url, status) VALUES (?, ?, ?, ?)').run(site.id, name, url, status);
    return res.status(200).json({ ok: true });
  }

  if (req.method === 'PUT') {
    const row = await db.prepare('SELECT * FROM listings WHERE id = ? AND site_id = ?').get(body.id, site.id);
    if (!row) return res.status(404).json({ error: 'Listing not found' });
    const url = body.url === undefined ? row.url : cleanUrl(body.url);
    if (body.url && !url) return res.status(400).json({ error: 'That link is not a web address' });
    const status = STATUSES.includes(body.status) ? body.status : row.status;
    const name = body.name ? String(body.name).trim().slice(0, 120) : row.name;
    const urlChanged = url !== row.url;
    await db
      .prepare(`UPDATE listings SET name = ?, url = ?, status = ?${urlChanged ? ', check_status = NULL, has_link = NULL, nofollow = NULL, checked_at = NULL' : ''} WHERE id = ?`)
      .run(name, url, status, row.id);
    return res.status(200).json({ ok: true });
  }

  if (req.method === 'DELETE') {
    await db.prepare('DELETE FROM listings WHERE id = ? AND site_id = ?').run(Number(req.query.listingId || body.id), site.id);
    return res.status(200).json({ ok: true });
  }

  res.setHeader('Allow', 'POST, PUT, DELETE');
  return res.status(405).json({ error: 'Method not allowed' });
});
