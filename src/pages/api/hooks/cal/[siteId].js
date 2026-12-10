import { getDb } from '@/lib/db';
import { decrypt } from '@/lib/crypto';
import { parseCalWebhook, recordCalBooking, verifyCalSignature } from '@/lib/cal';

// The signature covers the exact bytes Cal.com sent, so read the raw body.
export const config = { api: { bodyParser: false } };

const MAX_BODY = 256 * 1024;

async function readRawBody(req) {
  if (typeof req.body === 'string') return req.body;
  if (Buffer.isBuffer(req.body)) return req.body.toString('utf8');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    size += buf.length;
    if (size > MAX_BODY) throw Object.assign(new Error('Body too large'), { status: 413 });
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** Cal.com webhook for one booking-link product: /api/hooks/cal/<siteId>. */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const siteId = Number(req.query.siteId);
  if (!Number.isInteger(siteId) || siteId <= 0) return res.status(404).json({ error: 'Not found' });

  let raw;
  try {
    raw = await readRawBody(req);
  } catch (err) {
    return res.status(err.status || 400).json({ error: 'Could not read the request body' });
  }

  const db = await getDb();
  const link = await db.prepare('SELECT site_id, webhook_secret FROM cal_links WHERE site_id = ?').get(siteId);
  if (!link) return res.status(404).json({ error: 'Not found' });

  let secret;
  try {
    secret = decrypt(link.webhook_secret);
  } catch {
    return res.status(500).json({ error: 'Webhook secret could not be read' });
  }

  if (!verifyCalSignature(raw, req.headers['x-cal-signature-256'], secret)) {
    await db
      .prepare("UPDATE cal_links SET last_error = ? WHERE site_id = ?")
      .run('A webhook arrived with a missing or wrong signature. Check the secret in Cal.com matches this one.', siteId);
    return res.status(401).json({ error: 'Invalid signature' });
  }

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return res.status(400).json({ error: 'Body is not JSON. Turn off the custom payload template in Cal.com.' });
  }

  const event = parseCalWebhook(body);
  if (!event) {
    // PING tests and triggers we don't track still get a 200, so Cal.com keeps the webhook healthy.
    await db.prepare("UPDATE cal_links SET last_event_at = datetime('now'), last_error = NULL WHERE site_id = ?").run(siteId);
    return res.status(200).json({ ok: true, ignored: body?.triggerEvent || 'unknown' });
  }

  const result = await recordCalBooking(db, siteId, event);
  return res.status(200).json({ ok: true, ...result });
}
