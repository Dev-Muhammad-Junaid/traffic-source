import crypto from 'crypto';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { getDb } from '@/lib/db';
import { lookupCalLink } from '@/lib/cal-link-cache';
import { networkFromRequest, clientIp } from '@/lib/request-network';
import { bookingRedirectUrl, isLinkPreview } from '@/lib/cal';
const UAParser = require('ua-parser-js');

// Served at /go/<slug> (see the rewrite in next.config.mjs).
const VISITOR_COOKIE = 'ts_go_vid';
const ONE_YEAR = 365 * 24 * 60 * 60;

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

function referrerDomainOf(referrer) {
  if (!referrer) return null;
  try {
    return new URL(referrer).hostname;
  } catch {
    return null;
  }
}

const id = () => crypto.randomUUID();

// On Workers the click is saved after the redirect has gone out (waitUntil),
// so the visitor never waits on database writes. Elsewhere it is awaited.
function afterResponse(task) {
  try {
    const { ctx } = getCloudflareContext();
    if (ctx?.waitUntil) {
      ctx.waitUntil(task());
      return null;
    }
  } catch {
    // Not on the Cloudflare runtime.
  }
  return task();
}
const q = (v) => (typeof v === 'string' && v ? v.slice(0, 200) : null);

/** Record a click on a booking short link as a session, then redirect to Cal.com. */
export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).end();
  }

  const slug = String(req.query.slug || '').toLowerCase();

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer-when-downgrade');

  let link;
  let source;
  try {
    ({ link, source } = await lookupCalLink(getDb, slug));
  } catch (err) {
    console.error('[go] lookup failed with no fallback:', err?.message || err);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.status(503).end('Booking is briefly unavailable. Please try again in a moment.');
  }

  if (!link) {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.status(404).end('This booking link does not exist.');
  }

  const userAgent = req.headers['user-agent'] || '';
  // A fallback link has no product to record the click against.
  if (req.method === 'HEAD' || isLinkPreview(userAgent) || source === 'fallback') {
    res.setHeader('Location', source === 'fallback' ? bookingRedirectUrl(link.target_url, { query: req.query }) : link.target_url);
    return res.status(302).end();
  }

  let visitorId = readCookie(req, VISITOR_COOKIE);
  if (!visitorId || !/^[0-9a-f-]{36}$/.test(visitorId)) visitorId = id();
  const sessionId = id();

  const record = async () => {
    const db = await getDb();
    const ua = new UAParser(userAgent);
    const browser = ua.getBrowser();
    const os = ua.getOS();
    const deviceType = ua.getDevice().type || 'desktop';
    const network = networkFromRequest(req);
    const referrer = q(req.headers.referer || req.headers.referrer);
    const pathname = `/go/${link.slug}`;
    const today = new Date().toISOString().slice(0, 10);

    const returning = await db
      .prepare('SELECT 1 FROM sessions WHERE site_id = ? AND visitor_id = ? AND date(started_at) = ? LIMIT 1')
      .get(link.site_id, visitorId, today);

    await db
      .prepare(
        `INSERT INTO sessions (
          id, site_id, visitor_id, entry_page, exit_page,
          referrer, referrer_domain, utm_source, utm_medium, utm_campaign,
          utm_term, utm_content, country, city, continent, region, timezone, ip, isp, asn,
          browser, browser_version, os, os_version, device_type
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        sessionId,
        link.site_id,
        visitorId,
        pathname,
        pathname,
        referrer,
        referrerDomainOf(referrer),
        q(req.query.utm_source),
        q(req.query.utm_medium),
        q(req.query.utm_campaign),
        q(req.query.utm_term),
        q(req.query.utm_content),
        network.country,
        network.city,
        network.continent,
        network.region,
        network.timezone,
        clientIp(req),
        network.isp,
        network.asn,
        browser.name || null,
        browser.version || null,
        os.name || null,
        os.version || null,
        deviceType
      );

    await db
      .prepare('INSERT INTO page_views (site_id, session_id, visitor_id, pathname, hostname, referrer) VALUES (?, ?, ?, ?, ?, ?)')
      .run(link.site_id, sessionId, visitorId, pathname, req.headers.host || null, referrer);

    await db
      .prepare(
        `INSERT INTO daily_stats (site_id, date, page_views, sessions, visitors)
         VALUES (?, ?, 1, 1, ?)
         ON CONFLICT(site_id, date) DO UPDATE SET
           page_views = page_views + 1,
           sessions = sessions + 1,
           visitors = visitors + excluded.visitors`
      )
      .run(link.site_id, today, returning ? 0 : 1);
  };

  // Never strand a visitor on our domain because a write failed.
  await afterResponse(() =>
    record().catch((err) => console.error('[go] could not record click:', err?.message || err))
  );

  const secure = (req.headers['x-forwarded-proto'] || 'https') === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${VISITOR_COOKIE}=${visitorId}; Max-Age=${ONE_YEAR}; Path=/go; HttpOnly; SameSite=Lax${secure}`);
  res.setHeader('Location', bookingRedirectUrl(link.target_url, { query: req.query, sessionId, visitorId }));
  return res.status(302).end();
}
