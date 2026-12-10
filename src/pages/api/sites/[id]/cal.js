import { withAuth } from '@/lib/withAuth';
import { getDb } from '@/lib/db';
import { encrypt, decrypt } from '@/lib/crypto';
import { isValidSlug, newWebhookSecret, normalizeCalUrl, slugFromUrl } from '@/lib/cal';

function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

async function view(db, site) {
  const link = await db.prepare('SELECT * FROM cal_links WHERE site_id = ?').get(site.id);
  if (!link) return { link: null, suggestedTarget: normalizeCalUrl(site.domain) };
  const counts = await db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN status = 'booked' THEN 1 ELSE 0 END) AS booked,
              SUM(CASE WHEN session_id IS NOT NULL THEN 1 ELSE 0 END) AS credited
       FROM cal_bookings WHERE site_id = ?`
    )
    .get(site.id);
  let secret = null;
  try {
    secret = decrypt(link.webhook_secret);
  } catch {
    secret = null;
  }
  return {
    link: {
      slug: link.slug,
      targetUrl: link.target_url,
      shortUrl: `${appUrl()}/go/${link.slug}`,
      webhookUrl: `${appUrl()}/api/hooks/cal/${site.id}`,
      webhookSecret: secret,
      lastEventAt: link.last_event_at,
      lastError: link.last_error,
      createdAt: link.created_at,
    },
    bookings: { total: counts?.total || 0, booked: counts?.booked || 0, credited: counts?.credited || 0 },
  };
}

async function freeSlug(db, wanted, siteId) {
  let slug = wanted;
  for (let n = 2; n < 100; n++) {
    const taken = await db.prepare('SELECT site_id FROM cal_links WHERE slug = ?').get(slug);
    if (!taken || Number(taken.site_id) === Number(siteId)) return slug;
    slug = `${wanted.slice(0, 36)}-${n}`;
  }
  return `${wanted.slice(0, 30)}-${Date.now().toString(36)}`;
}

/**
 * The booking short link and Cal.com webhook for one cal_link product.
 * GET: current setup. POST: create it. PUT: change the target or slug, or
 * rotate the secret ({ rotateSecret: true }). DELETE: remove it.
 */
export default withAuth(async function handler(req, res) {
  const db = await getDb();
  const site = await db
    .prepare('SELECT * FROM sites WHERE id = ? AND user_id = ?')
    .get(req.query.id, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Product not found' });
  if (site.kind !== 'cal_link') return res.status(400).json({ error: 'Only Cal.com link products have a booking link' });

  if (req.method === 'GET') return res.status(200).json(await view(db, site));

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

  if (req.method === 'POST') {
    const existing = await db.prepare('SELECT site_id FROM cal_links WHERE site_id = ?').get(site.id);
    if (existing) return res.status(409).json({ error: 'This product already has a booking link' });
    const target = normalizeCalUrl(body.targetUrl || site.domain);
    if (!target) return res.status(400).json({ error: 'Enter the Cal.com booking page, like cal.com/you/30min' });
    const wanted = body.slug ? String(body.slug).toLowerCase() : slugFromUrl(target);
    if (!isValidSlug(wanted)) return res.status(400).json({ error: 'Use lowercase letters, numbers and dashes for the short link' });
    const slug = await freeSlug(db, wanted, site.id);
    await db
      .prepare('INSERT INTO cal_links (site_id, slug, target_url, webhook_secret) VALUES (?, ?, ?, ?)')
      .run(site.id, slug, target, encrypt(newWebhookSecret()));
    return res.status(201).json(await view(db, site));
  }

  if (req.method === 'PUT') {
    const link = await db.prepare('SELECT * FROM cal_links WHERE site_id = ?').get(site.id);
    if (!link) return res.status(404).json({ error: 'Create the booking link first' });
    if (body.targetUrl !== undefined) {
      const target = normalizeCalUrl(body.targetUrl);
      if (!target) return res.status(400).json({ error: 'Enter the Cal.com booking page, like cal.com/you/30min' });
      await db.prepare('UPDATE cal_links SET target_url = ? WHERE site_id = ?').run(target, site.id);
    }
    if (body.slug !== undefined && body.slug !== link.slug) {
      const slug = String(body.slug).toLowerCase();
      if (!isValidSlug(slug)) return res.status(400).json({ error: 'Use lowercase letters, numbers and dashes for the short link' });
      const taken = await db.prepare('SELECT site_id FROM cal_links WHERE slug = ?').get(slug);
      if (taken && Number(taken.site_id) !== Number(site.id)) return res.status(409).json({ error: 'That short link is taken' });
      await db.prepare('UPDATE cal_links SET slug = ? WHERE site_id = ?').run(slug, site.id);
    }
    if (body.rotateSecret) {
      await db
        .prepare('UPDATE cal_links SET webhook_secret = ?, last_error = NULL WHERE site_id = ?')
        .run(encrypt(newWebhookSecret()), site.id);
    }
    return res.status(200).json(await view(db, site));
  }

  if (req.method === 'DELETE') {
    await db.prepare('DELETE FROM cal_links WHERE site_id = ?').run(site.id);
    return res.status(200).json(await view(db, site));
  }

  res.setHeader('Allow', 'GET, POST, PUT, DELETE');
  return res.status(405).json({ error: 'Method not allowed' });
});
