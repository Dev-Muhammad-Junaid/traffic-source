/**
 * Outbound API limits for every connected platform.
 *
 * - fetchWithLimits() wraps fetch for one provider: a per-request timeout,
 *   retries on 429, 5xx and network errors with exponential backoff and
 *   jitter, Retry-After honoured, and a total time budget so a sync never
 *   outlives the Worker.
 * - A per-provider daily call budget and a cooldown live in D1
 *   (provider_limits). When a provider says "slow down" (429, quota
 *   exceeded, Bing ThrottleIP) the cooldown is set, and every later call
 *   fails fast with RateLimitError until it passes. Syncs catch that error,
 *   stop the run and record a readable message, instead of hitting the API
 *   again for each remaining site.
 *
 * Budgets are deliberately below each platform's published quota, so one
 * busy day of manual resyncs cannot use up the project's quota.
 */
import { getDb } from './db';

export const PROVIDERS = {
  // Search Console API: 1,200 queries/min per user, 30M/day per project.
  gsc: { label: 'Google Search Console', dailyCap: 2000, cooldownMs: 15 * 60 * 1000 },
  // GA4 Data API: about 25k core tokens/day per property; a report costs ~10.
  ga4: { label: 'Google Analytics', dailyCap: 1000, cooldownMs: 60 * 60 * 1000 },
  // Bing Webmaster: no published quota; it throttles by IP (ThrottleIP).
  bing: { label: 'Bing Webmaster', dailyCap: 500, cooldownMs: 15 * 60 * 1000 },
  // oauth2.googleapis.com token refreshes (user OAuth and service accounts).
  google_oauth: { label: 'Google sign-in', dailyCap: 2000, cooldownMs: 5 * 60 * 1000 },
  // App Store Connect API: about 3,600 requests/hour per key.
  app_store: { label: 'App Store Connect', dailyCap: 1500, cooldownMs: 60 * 60 * 1000 },
  // Public App Store pages, for ratings and icons: one read per app a day.
  itunes: { label: 'App Store ratings', dailyCap: 300, cooldownMs: 15 * 60 * 1000 },
  // App Store web search pages, for ASO keyword ranks (top 12 per keyword and country).
  app_search: { label: 'App Store search', dailyCap: 600, cooldownMs: 30 * 60 * 1000 },
  // Play Console reports (Cloud Storage), reviews (200 GETs/hour) and vitals.
  google_play: { label: 'Google Play', dailyCap: 1000, cooldownMs: 60 * 60 * 1000 },
  // Stripe: 100 read requests/second in live mode; a sync makes a few per product.
  stripe: { label: 'Stripe', dailyCap: 2000, cooldownMs: 15 * 60 * 1000 },
  // Public Chrome Web Store listing pages: one read per extension a day.
  chrome_web_store: { label: 'Chrome Web Store', dailyCap: 200, cooldownMs: 60 * 60 * 1000 },
  // Growth: URL Inspection allows 2,000 calls a day and 600 a minute per property.
  gsc_inspect: { label: 'URL Inspection', dailyCap: 600, cooldownMs: 60 * 60 * 1000 },
  // Your own sites' robots.txt, sitemaps and pages, and listing pages.
  site_fetch: { label: 'Site checks', dailyCap: 2000, cooldownMs: 15 * 60 * 1000 },
  // PageSpeed Insights: 25,000 a day with a key; far fewer without one.
  pagespeed: { label: 'PageSpeed Insights', dailyCap: 100, cooldownMs: 60 * 60 * 1000 },
  // Google Search Status Dashboard feed of ranking updates.
  google_status: { label: 'Google Search Status', dailyCap: 50, cooldownMs: 60 * 60 * 1000 },
  // AI answer tracking: each call is a paid search-backed answer, so caps are low.
  anthropic: { label: 'Claude', dailyCap: 150, cooldownMs: 30 * 60 * 1000 },
  openai: { label: 'ChatGPT (OpenAI API)', dailyCap: 150, cooldownMs: 30 * 60 * 1000 },
  perplexity: { label: 'Perplexity', dailyCap: 150, cooldownMs: 30 * 60 * 1000 },
  gemini: { label: 'Gemini', dailyCap: 150, cooldownMs: 30 * 60 * 1000 },
};

export class RateLimitError extends Error {
  constructor(provider, message, retryAt) {
    super(message);
    this.name = 'RateLimitError';
    this.code = 'rate_limited';
    this.provider = provider;
    this.retryAt = retryAt || null;
  }
}

export function isRateLimitError(err) {
  return err?.code === 'rate_limited';
}

const RETRY_STATUSES = new Set([429, 500, 502, 503, 504]);
const QUOTA_TEXT = /quota|rateLimitExceeded|userRateLimitExceeded|RESOURCE_EXHAUSTED|ThrottleIP|Too Many Requests/i;

function sqlTime(ms) {
  return new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
}

function utcDay(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Retry-After is either seconds or an HTTP date. Returns milliseconds or null. */
export function parseRetryAfter(value, now = Date.now()) {
  if (value == null || value === '') return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const at = Date.parse(String(value));
  return Number.isFinite(at) ? Math.max(0, at - now) : null;
}

/** Exponential backoff with jitter: attempt 0 → ~base, doubling, capped. */
export function backoffDelay(attempt, { baseMs = 500, maxMs = 8000, random = Math.random } = {}) {
  const raw = Math.min(maxMs, baseMs * 2 ** attempt);
  return Math.round(raw * (0.5 + random() / 2));
}

function config(provider) {
  return PROVIDERS[provider] || { label: provider, dailyCap: 1000, cooldownMs: 15 * 60 * 1000 };
}

export async function getProviderState(provider, now = Date.now()) {
  const db = await getDb();
  const row = await db.prepare('SELECT * FROM provider_limits WHERE provider = ?').get(provider);
  const cfg = config(provider);
  const today = utcDay(now);
  const calls = row && row.day === today ? row.calls || 0 : 0;
  const cooldownUntil = row?.cooldown_until && Date.parse(`${row.cooldown_until}Z`) > now ? row.cooldown_until : null;
  return {
    provider,
    label: cfg.label,
    day: today,
    calls,
    daily_cap: cfg.dailyCap,
    remaining: Math.max(0, cfg.dailyCap - calls),
    cooldown_until: cooldownUntil,
    last_status: row?.last_status ?? null,
    last_error: row?.last_error ?? null,
  };
}

export async function listProviderStates(now = Date.now()) {
  const out = [];
  for (const provider of Object.keys(PROVIDERS)) out.push(await getProviderState(provider, now));
  return out;
}

/** Throws RateLimitError while the provider is cooling down or out of budget. */
export async function assertProviderAvailable(provider, now = Date.now()) {
  const state = await getProviderState(provider, now);
  if (state.cooldown_until) {
    throw new RateLimitError(
      provider,
      `${state.label} asked us to slow down. Paused until ${state.cooldown_until} UTC; the next scheduled sync will pick it up.`,
      state.cooldown_until
    );
  }
  if (state.remaining <= 0) {
    const tomorrow = sqlTime(Date.parse(`${state.day}T00:00:00Z`) + 86400000);
    throw new RateLimitError(
      provider,
      `${state.label} daily budget of ${state.daily_cap} calls is used up. Resumes at ${tomorrow} UTC.`,
      tomorrow
    );
  }
  return state;
}

export async function recordCall(provider, status = null, now = Date.now()) {
  const db = await getDb();
  const today = utcDay(now);
  await db
    .prepare(
      `INSERT INTO provider_limits (provider, day, calls, last_status, updated_at)
       VALUES (?, ?, 1, ?, ?)
       ON CONFLICT(provider) DO UPDATE SET
         calls = CASE WHEN provider_limits.day = excluded.day THEN provider_limits.calls + 1 ELSE 1 END,
         day = excluded.day,
         last_status = excluded.last_status,
         updated_at = excluded.updated_at`
    )
    .run(provider, today, status, sqlTime(now));
}

export async function recordLimit(provider, { retryAfterMs = null, status = null, message = '' } = {}, now = Date.now()) {
  const db = await getDb();
  const cfg = config(provider);
  const wait = Math.max(retryAfterMs ?? 0, cfg.cooldownMs);
  const until = sqlTime(now + wait);
  await db
    .prepare(
      `INSERT INTO provider_limits (provider, day, calls, cooldown_until, last_status, last_error, updated_at)
       VALUES (?, ?, 0, ?, ?, ?, ?)
       ON CONFLICT(provider) DO UPDATE SET
         cooldown_until = excluded.cooldown_until,
         last_status = excluded.last_status,
         last_error = excluded.last_error,
         updated_at = excluded.updated_at`
    )
    .run(provider, utcDay(now), until, status, String(message).slice(0, 300), sqlTime(now));
  return until;
}

export async function clearCooldown(provider) {
  const db = await getDb();
  await db.prepare('UPDATE provider_limits SET cooldown_until = NULL WHERE provider = ?').run(provider);
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function looksLikeQuota(res) {
  if (res.status === 429) return true;
  if (res.status !== 403) return false;
  const text = await res.clone().text().catch(() => '');
  return QUOTA_TEXT.test(text);
}

/**
 * fetch() for one provider with limits applied. Returns the Response for any
 * final status the caller should handle (2xx, 4xx other than quota, a 5xx
 * after the last retry). Throws RateLimitError on quota, and Error on timeout
 * or network failure after the last retry.
 */
export async function fetchWithLimits(provider, url, init = {}, opts = {}) {
  const {
    retries = 2,
    timeoutMs = 20000,
    budgetMs = 25000,
    maxInlineWaitMs = 5000,
    sleep = defaultSleep,
    now = () => Date.now(),
    random = Math.random,
  } = opts;
  const started = now();
  const label = config(provider).label;
  await assertProviderAvailable(provider, started);

  let lastError = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const left = budgetMs - (now() - started);
    if (left <= 0) break;
    let res;
    try {
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(Math.min(timeoutMs, left)) });
    } catch (err) {
      const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      lastError = new Error(timedOut ? `${label} did not answer in time` : `${label} request failed: ${err?.message || err}`);
      await recordCall(provider, 0, now());
      const delay = backoffDelay(attempt, { random });
      if (attempt < retries && delay < budgetMs - (now() - started)) {
        await sleep(delay);
        continue;
      }
      throw lastError;
    }

    await recordCall(provider, res.status, now());

    if (await looksLikeQuota(res)) {
      const retryAfterMs = parseRetryAfter(res.headers.get('retry-after'), now());
      const delay = retryAfterMs ?? backoffDelay(attempt, { random });
      if (attempt < retries && delay <= maxInlineWaitMs && delay < budgetMs - (now() - started)) {
        await sleep(delay);
        continue;
      }
      const body = await res.text().catch(() => '');
      const until = await recordLimit(provider, { retryAfterMs, status: res.status, message: body.slice(0, 300) }, now());
      throw new RateLimitError(provider, `${label} rate limit reached (HTTP ${res.status}). Paused until ${until} UTC.`, until);
    }

    if (RETRY_STATUSES.has(res.status) && attempt < retries) {
      const delay = parseRetryAfter(res.headers.get('retry-after'), now()) ?? backoffDelay(attempt, { random });
      if (delay <= maxInlineWaitMs && delay < budgetMs - (now() - started)) {
        await sleep(delay);
        continue;
      }
    }
    return res;
  }
  throw lastError || new Error(`${label} did not answer within the time budget`);
}
