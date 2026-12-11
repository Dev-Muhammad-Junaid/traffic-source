/**
 * Stripe payments → conversions, for every product with a Stripe key.
 *
 * Runs every 6 hours on Cloudflare (worker-entry.js → /api/cron/stripe-sync)
 * and every minute on a plain Node server (instrumentation.js).
 *
 * Each product keeps the time of its last good run (app_settings,
 * stripe_sync_<siteId>). A run reads paid Checkout sessions and refunds
 * created since then, minus an hour of overlap, so a missed run is healed
 * by the next one. The first run backfills BACKFILL_DAYS. Conversions are
 * de-duplicated by payment intent and checkout session id.
 *
 * Stripe's REST API is called directly through fetchWithLimits('stripe'),
 * so it shares the daily budget, retries and cooldown of every other
 * platform. (The Stripe SDK isn't bundled into the Cloudflare Worker, and
 * two read-only list calls don't need it.)
 */
import { getDb } from './db';
import { openStripeKey, upgradePlainStripeKeys } from './stripe-key';
import { fetchWithLimits, getProviderState, isRateLimitError } from './rate-limit';

export const BACKFILL_DAYS = 30;
const OVERLAP_SECONDS = 60 * 60;
const MAX_PAGES = 10; // 100 objects a page

const stateKey = (siteId) => `stripe_sync_${siteId}`;

async function lastSyncOf(db, siteId) {
  const row = await db.prepare('SELECT value FROM app_settings WHERE key = ?').get(stateKey(siteId));
  const t = Number(row?.value);
  return Number.isFinite(t) && t > 0 ? t : null;
}

async function saveLastSync(db, siteId, unixSeconds) {
  await db
    .prepare(
      `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
    )
    .run(stateKey(siteId), String(unixSeconds));
}

/** Start of the window to read: last good run minus overlap, never older than the backfill. */
export function syncWindowStart(lastSync, nowSeconds) {
  const floor = nowSeconds - BACKFILL_DAYS * 86400;
  if (!lastSync) return floor;
  return Math.max(floor, lastSync - OVERLAP_SECONDS);
}

/** Flatten { created: { gte: 1 } } into Stripe's created[gte]=1 form. */
export function stripeQuery(params, prefix = '') {
  const out = [];
  for (const [k, v] of Object.entries(params || {})) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') out.push(stripeQuery(v, key));
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out.filter(Boolean).join('&');
}

/** A minimal read-only Stripe client: GET a list endpoint. */
export function stripeClient(secretKey) {
  const list = (path) => async (params) => {
    const res = await fetchWithLimits('stripe', `https://api.stripe.com/v1/${path}?${stripeQuery(params)}`, {
      headers: { Authorization: `Bearer ${secretKey}`, 'Stripe-Version': '2024-06-20' },
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(`Stripe ${path}: ${body?.error?.message || `HTTP ${res.status}`}`);
      err.status = res.status;
      throw err;
    }
    return body;
  };
  return {
    checkout: { sessions: { list: list('checkout/sessions') } },
    refunds: { list: list('refunds') },
  };
}

async function listAll(listFn, params) {
  const out = [];
  let startingAfter;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await listFn({ ...params, limit: 100, ...(startingAfter ? { starting_after: startingAfter } : {}) });
    out.push(...(res.data || []));
    if (!res.has_more || !res.data?.length) return { items: out, complete: true };
    startingAfter = res.data[res.data.length - 1].id;
  }
  return { items: out, complete: false };
}

async function recordSession(db, site, session) {
  const paymentIntentId = session.payment_intent || session.id;
  const existing = await db
    .prepare('SELECT id FROM conversions WHERE (payment_intent_id = ? OR stripe_event_id = ?) AND site_id = ?')
    .get(paymentIntentId, session.id, site.id);
  if (existing) return false;

  let visitorId = session.metadata?.ts_visitor_id || null;
  let sessionId = session.metadata?.ts_session_id || null;

  if (!visitorId && session.client_reference_id) {
    const parts = session.client_reference_id.split('|');
    if (parts.length === 3) {
      visitorId = parts[0];
      sessionId = parts[1];
    }
  }

  let utmSource = null;
  let utmMedium = null;
  let utmCampaign = null;
  let referrerDomain = null;

  if (sessionId) {
    const origSession = await db
      .prepare('SELECT * FROM sessions WHERE id = ? AND site_id = ?')
      .get(sessionId, site.id);
    if (origSession) {
      utmSource = origSession.utm_source;
      utmMedium = origSession.utm_medium;
      utmCampaign = origSession.utm_campaign;
      referrerDomain = origSession.referrer_domain;
    }
  }

  if (!utmSource && visitorId) {
    const recentSession = await db
      .prepare('SELECT * FROM sessions WHERE visitor_id = ? AND site_id = ? ORDER BY started_at DESC LIMIT 1')
      .get(visitorId, site.id);
    if (recentSession) {
      if (!sessionId) sessionId = recentSession.id;
      utmSource = recentSession.utm_source;
      utmMedium = recentSession.utm_medium;
      utmCampaign = recentSession.utm_campaign;
      referrerDomain = recentSession.referrer_domain;
    }
  }

  const amount = session.amount_total || 0;
  const currency = session.currency || 'usd';

  let affiliateId = null;
  if (visitorId) {
    const affiliateVisit = await db
      .prepare('SELECT affiliate_id FROM affiliate_visits WHERE visitor_id = ? AND site_id = ? ORDER BY landed_at DESC LIMIT 1')
      .get(visitorId, site.id);
    if (affiliateVisit) affiliateId = affiliateVisit.affiliate_id;
  }

  const result = await db.prepare(
    `INSERT OR IGNORE INTO conversions (
      site_id, session_id, visitor_id, stripe_event_id,
      stripe_customer_id, stripe_customer_email, payment_intent_id,
      amount, currency, status,
      utm_source, utm_medium, utm_campaign, referrer_domain, affiliate_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    site.id,
    sessionId,
    visitorId,
    session.id,
    session.customer || null,
    session.customer_email || session.customer_details?.email || null,
    paymentIntentId,
    amount,
    currency,
    'completed',
    utmSource,
    utmMedium,
    utmCampaign,
    referrerDomain,
    affiliateId
  );
  return (result?.changes ?? 1) > 0;
}

export async function syncStripePayments({ now = Date.now() } = {}) {
  const db = await getDb();
  await upgradePlainStripeKeys(db);

  const sites = await db
    .prepare('SELECT id, stripe_secret_key FROM sites WHERE stripe_secret_key IS NOT NULL')
    .all();

  if (sites.length === 0) return { sites: 0, conversions: 0, refunds: 0 };

  const nowSeconds = Math.floor(now / 1000);
  let totalProcessed = 0;
  let totalRefunds = 0;
  const errors = [];

  for (const site of sites) {
    const secretKey = openStripeKey(site.stripe_secret_key);
    if (!secretKey) {
      console.error(`[stripe-sync] site ${site.id}: the saved Stripe key can't be read (encryption key changed?); skipping`);
      errors.push({ siteId: site.id, error: 'unreadable_key' });
      continue;
    }
    const stripe = stripeClient(secretKey);
    const since = syncWindowStart(await lastSyncOf(db, site.id), nowSeconds);

    try {
      const sessions = await listAll((p) => stripe.checkout.sessions.list(p), { status: 'complete', created: { gte: since } });
      for (const session of sessions.items) {
        if (session.payment_status !== 'paid') continue;
        if (await recordSession(db, site, session)) totalProcessed++;
      }

      // Refunds made in the window, whenever the charge was: listing charges
      // by creation date would miss a refund of an older payment.
      const refunds = await listAll((p) => stripe.refunds.list(p), { created: { gte: since } });
      for (const refund of refunds.items) {
        if (!refund.payment_intent || (refund.status && refund.status !== 'succeeded')) continue;
        const updated = await db
          .prepare("UPDATE conversions SET status = 'refunded' WHERE payment_intent_id = ? AND site_id = ? AND status = 'completed'")
          .run(refund.payment_intent, site.id);
        if (updated.changes > 0) totalRefunds++;
      }

      // Only move the mark forward when everything in the window was read.
      if (sessions.complete && refunds.complete) await saveLastSync(db, site.id, nowSeconds);
    } catch (stripeErr) {
      console.error(`Stripe sync error for site ${site.id}:`, stripeErr.message);
      errors.push({ siteId: site.id, error: stripeErr.message });
      // Stripe said slow down (the SDK may wrap our RateLimitError): stop, the next run carries on.
      const cooling = isRateLimitError(stripeErr) || (await getProviderState('stripe', now)).cooldown_until;
      if (cooling) return { sites: sites.length, conversions: totalProcessed, refunds: totalRefunds, errors, stopped: 'rate_limited' };
    }
  }

  return { sites: sites.length, conversions: totalProcessed, refunds: totalRefunds, ...(errors.length ? { errors } : {}) };
}
