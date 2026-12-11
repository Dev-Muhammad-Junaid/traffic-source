/**
 * Cal.com booking links.
 *
 * Each cal_link product gets an owned short link, /go/<slug>. A click there
 * records a session for the product (channel, country, device) and redirects
 * to the Cal.com page with the session and visitor ids as
 * metadata[ts_session] / metadata[ts_visitor]. Cal.com stores those query
 * parameters on the booking and sends them back in its webhook, so each
 * booking can be credited to the click, and through it to a channel.
 *
 * A site of the same owner can do the same without the short link: its own
 * booking buttons add the tracker's ids (window.__ts) to the Cal.com URL when
 * clicked, and the booking is credited to that visit and how it arrived.
 *
 * Webhooks are signed: X-Cal-Signature-256 is the hex HMAC-SHA256 of the raw
 * body with the secret set on the webhook in Cal.com.
 */
import crypto from 'crypto';

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];

/** "cal.com/you/30min" or a full URL → "https://cal.com/you/30min", else null. */
export function normalizeCalUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!url.hostname.includes('.')) return null;
  const path = url.pathname.replace(/\/+$/, '');
  if (!path || path === '/') return null;
  url.protocol = 'https:';
  url.pathname = path;
  url.hash = '';
  return url.toString();
}

/** A readable slug for the short link, from the booking page's path. */
export function slugFromUrl(target) {
  let path = '';
  try {
    path = new URL(target).pathname;
  } catch {
    path = String(target || '');
  }
  const slug = path
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  return slug || 'book';
}

export function isValidSlug(slug) {
  return /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(String(slug || ''));
}

export function newWebhookSecret() {
  return crypto.randomBytes(24).toString('hex');
}

/** True when X-Cal-Signature-256 matches the raw body. */
export function verifyCalSignature(rawBody, signature, secret) {
  if (!signature || !secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const given = String(signature).trim().toLowerCase().replace(/^sha256=/, '');
  if (given.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/** Cal.com URL to send a click to, with UTM tags and our ids passed through. */
export function bookingRedirectUrl(target, { query = {}, sessionId, visitorId } = {}) {
  const url = new URL(target);
  for (const key of UTM_KEYS) {
    const value = query[key];
    if (typeof value === 'string' && value && !url.searchParams.has(key)) {
      url.searchParams.set(key, value.slice(0, 200));
    }
  }
  if (sessionId) url.searchParams.set('metadata[ts_session]', sessionId);
  if (visitorId) url.searchParams.set('metadata[ts_visitor]', visitorId);
  return url.toString();
}

// Link previews (chat apps, social cards) and crawlers fetch the short link
// without a person behind it. They still get redirected but are not counted.
const PREVIEW_BOTS =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|telegram|skypeuripreview|discord|vkshare|redditbot|quora link|pinterest|bitlybot|outbrain|google-read-aloud|headless|curl\/|wget\/|python-requests|go-http-client|node-fetch|axios\//i;

export function isLinkPreview(userAgent) {
  if (!userAgent) return true;
  return PREVIEW_BOTS.test(String(userAgent));
}

const STATUS_BY_TRIGGER = {
  BOOKING_CREATED: 'booked',
  BOOKING_REQUESTED: 'pending',
  BOOKING_RESCHEDULED: 'booked',
  BOOKING_CANCELLED: 'cancelled',
  BOOKING_REJECTED: 'rejected',
  BOOKING_PAID: 'booked',
};

function emailDomain(email) {
  const at = String(email || '').lastIndexOf('@');
  return at > 0 ? String(email).slice(at + 1).toLowerCase().slice(0, 120) : null;
}

const clip = (v, n) => (v == null ? null : String(v).slice(0, n));

/**
 * The parts of a Cal.com webhook we keep. Returns null for triggers that are
 * not about a booking's state (PING, MEETING_STARTED, ...). Attendee names and
 * emails are not stored: only the email domain, to tell companies apart.
 */
export function parseCalWebhook(body) {
  const trigger = body?.triggerEvent;
  const status = STATUS_BY_TRIGGER[trigger];
  // Some payload versions put the booking at the root instead of in `payload`.
  const p = body?.payload && typeof body.payload === 'object' ? body.payload : body;
  if (!status || !p?.uid) return null;
  const meta = p.metadata && typeof p.metadata === 'object' ? p.metadata : {};
  return {
    trigger,
    uid: clip(p.uid, 120),
    bookingId: Number.isFinite(Number(p.bookingId)) ? Number(p.bookingId) : null,
    eventType: clip(p.type || p.eventTypeSlug, 120),
    title: clip(p.eventTitle || p.title, 200),
    status: trigger === 'BOOKING_CREATED' && String(p.status).toUpperCase() === 'PENDING' ? 'pending' : status,
    startTime: clip(p.startTime, 40),
    endTime: clip(p.endTime, 40),
    attendeeDomain: emailDomain(Array.isArray(p.attendees) ? p.attendees[0]?.email : null),
    rescheduledFrom: trigger === 'BOOKING_RESCHEDULED' ? clip(p.rescheduleUid || p.fromReschedule, 120) : null,
    sessionId: clip(meta.ts_session, 80),
    visitorId: clip(meta.ts_visitor, 80),
  };
}

/**
 * Store one booking event. A booking is credited to the session it carries:
 * a short-link click on this product, or a visit to another product with the
 * same owner (never someone else's). A rescheduled booking inherits the credit
 * of the booking it replaces.
 */
export async function recordCalBooking(db, siteId, event) {
  let credit = { sessionId: null, visitorId: null, utmSource: null, utmMedium: null, utmCampaign: null, referrerDomain: null };

  if (event.sessionId) {
    const s = await db
      .prepare(
        `SELECT s.id, s.visitor_id, s.utm_source, s.utm_medium, s.utm_campaign, s.referrer_domain
         FROM sessions s
         JOIN sites src ON src.id = s.site_id
         JOIN sites own ON own.id = ? AND own.user_id = src.user_id
         WHERE s.id = ?`
      )
      .get(siteId, event.sessionId);
    if (s) {
      credit = {
        sessionId: s.id,
        visitorId: s.visitor_id,
        utmSource: s.utm_source,
        utmMedium: s.utm_medium,
        utmCampaign: s.utm_campaign,
        referrerDomain: s.referrer_domain,
      };
    }
  }

  if (event.rescheduledFrom) {
    const old = await db
      .prepare('SELECT session_id, visitor_id, utm_source, utm_medium, utm_campaign, referrer_domain FROM cal_bookings WHERE uid = ? AND site_id = ?')
      .get(event.rescheduledFrom, siteId);
    if (old) {
      if (!credit.sessionId) {
        credit = {
          sessionId: old.session_id,
          visitorId: old.visitor_id,
          utmSource: old.utm_source,
          utmMedium: old.utm_medium,
          utmCampaign: old.utm_campaign,
          referrerDomain: old.referrer_domain,
        };
      }
      await db
        .prepare("UPDATE cal_bookings SET status = 'rescheduled', updated_at = datetime('now') WHERE uid = ? AND site_id = ?")
        .run(event.rescheduledFrom, siteId);
    }
  }

  const existing = await db.prepare('SELECT uid, site_id FROM cal_bookings WHERE uid = ?').get(event.uid);
  if (existing && Number(existing.site_id) !== Number(siteId)) {
    // The same booking id under another product: never let one webhook overwrite another's data.
    return { stored: false, reason: 'belongs_to_other_product' };
  }

  if (existing) {
    await db
      .prepare(
        `UPDATE cal_bookings SET
           status = ?,
           start_time = COALESCE(?, start_time),
           end_time = COALESCE(?, end_time),
           title = COALESCE(?, title),
           event_type = COALESCE(?, event_type),
           session_id = COALESCE(session_id, ?),
           visitor_id = COALESCE(visitor_id, ?),
           utm_source = COALESCE(utm_source, ?),
           utm_medium = COALESCE(utm_medium, ?),
           utm_campaign = COALESCE(utm_campaign, ?),
           referrer_domain = COALESCE(referrer_domain, ?),
           updated_at = datetime('now')
         WHERE uid = ?`
      )
      .run(
        event.status,
        event.startTime,
        event.endTime,
        event.title,
        event.eventType,
        credit.sessionId,
        credit.visitorId,
        credit.utmSource,
        credit.utmMedium,
        credit.utmCampaign,
        credit.referrerDomain,
        event.uid
      );
  } else {
    await db
      .prepare(
        `INSERT INTO cal_bookings (
           uid, site_id, booking_id, event_type, title, status, start_time, end_time,
           attendee_domain, rescheduled_from, session_id, visitor_id,
           utm_source, utm_medium, utm_campaign, referrer_domain
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        event.uid,
        siteId,
        event.bookingId,
        event.eventType,
        event.title,
        event.status,
        event.startTime,
        event.endTime,
        event.attendeeDomain,
        event.rescheduledFrom,
        credit.sessionId,
        credit.visitorId,
        credit.utmSource,
        credit.utmMedium,
        credit.utmCampaign,
        credit.referrerDomain
      );
  }

  await db
    .prepare("UPDATE cal_links SET last_event_at = datetime('now'), last_error = NULL WHERE site_id = ?")
    .run(siteId);

  return { stored: true, credited: Boolean(credit.sessionId) };
}
