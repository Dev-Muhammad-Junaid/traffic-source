/**
 * Setup checklist for a product: what it needs before its numbers mean
 * something, in order, with what is already done. Each kind gets its own
 * steps. Required steps decide "set up"; optional ones only add data.
 */
import { getAppStoreCredentials } from './app-store';
import { getPlayCredentials } from './google-play';

const one = async (db, sql, ...params) => db.prepare(sql).get(...params);

async function linked(db, table, siteId) {
  try {
    return Boolean(await one(db, `SELECT 1 AS ok FROM ${table} WHERE site_id = ?`, siteId));
  } catch {
    return false;
  }
}

function step(key, title, done, { detail, href, optional = false, waiting = false } = {}) {
  return { key, title, status: done ? 'done' : waiting ? 'waiting' : optional ? 'optional' : 'todo', optional, detail: detail || null, href: href || null };
}

async function searchSteps(db, site, base) {
  return [
    step('gsc', 'Link Google Search Console', await linked(db, 'gsc_site_links', site.id), {
      detail: 'Search clicks, impressions and queries. Connect Google once in Integrations, then pick the property.',
      href: `${base}/gsc`,
      optional: true,
    }),
    step('bing', 'Link Bing Webmaster Tools', await linked(db, 'bing_site_links', site.id), {
      detail: 'Bing also feeds Copilot and ChatGPT search.',
      href: `${base}/bing`,
      optional: true,
    }),
  ];
}

async function ga4Step(db, site, base, detail) {
  return step('ga4', 'Link Google Analytics', await linked(db, 'ga4_site_links', site.id), {
    detail,
    href: `${base}/ga4`,
    optional: true,
  });
}

export async function setupChecklist(db, site) {
  const kind = site.kind || 'website';
  const base = `/analytics/${site.id}`;
  const steps = [];

  if (kind === 'website') {
    const visit = await one(db, 'SELECT MIN(timestamp) AS first FROM page_views WHERE site_id = ?', site.id).catch(() => null);
    steps.push(
      step('snippet', 'Add the tracking snippet', Boolean(visit?.first), {
        detail: visit?.first
          ? `First visit recorded ${String(visit.first).slice(0, 10)}.`
          : 'Paste it before </head> on every page, then check the install or open your site once.',
        href: `${base}/settings#tracking`,
      })
    );
    steps.push(...(await searchSteps(db, site, base)));
    steps.push(await ga4Step(db, site, base, 'Shows GA4 next to this dashboard, if the site also runs Google Analytics.'));
    steps.push(
      step('stripe', 'Connect Stripe', Boolean(site.stripe_secret_key || site.stripe_connected), {
        detail: 'Payments credited to the visit and channel that brought them.',
        href: `${base}/settings#revenue`,
        optional: true,
      })
    );
  } else if (kind === 'cal_link') {
    const link = await one(db, 'SELECT slug, last_event_at, last_error FROM cal_links WHERE site_id = ?', site.id).catch(() => null);
    steps.push(step('cal_link', 'Create the booking short link', Boolean(link), { detail: 'Share it instead of the Cal.com address.', href: `${base}/settings` }));
    steps.push(
      step('cal_webhook', 'Connect the Cal.com webhook', Boolean(link?.last_event_at) && !link?.last_error, {
        detail: link?.last_error || 'Cal.com reports each booking back, so bookings show up here.',
        href: `${base}/settings`,
        waiting: Boolean(link) && !link?.last_event_at,
      })
    );
    steps.push(await ga4Step(db, site, base, "Cal.com's Google Analytics app reports booking page views."));
  } else if (kind === 'extension') {
    const links = await db.prepare('SELECT store, status, last_sync_at, last_error FROM app_links WHERE site_id = ?').all(site.id);
    const chrome = links.find((l) => l.store === 'chrome_web_store');
    const mac = links.find((l) => l.store === 'app_store');
    const anyStore = links.length > 0;
    steps.push(
      step('store', 'Add a store listing', anyStore, {
        detail: 'The Chrome Web Store link, the Mac App Store (Safari) link, or both.',
        href: `${base}/settings`,
      })
    );
    steps.push(
      step('chrome', 'Sync the Chrome Web Store listing', Boolean(chrome?.last_sync_at) && chrome?.status !== 'error', {
        detail: chrome?.last_error || 'Users and rating, once a day.',
        href: `${base}/settings`,
        optional: !chrome,
      })
    );
    steps.push(
      step('mac', 'Sync the Mac App Store (Safari) listing', Boolean(mac?.last_sync_at) && mac?.status !== 'error', {
        detail: mac?.status === 'error' ? mac.last_error : 'Downloads, proceeds and reviews from App Store Connect.',
        href: mac ? `${base}/settings` : '/settings?tab=integrations',
        optional: !mac,
      })
    );
    steps.push(await ga4Step(db, site, base, 'The GA4 property the Chrome Web Store listing reports to.'));
  } else if (kind === 'ios_app' || kind === 'android_app') {
    const ios = kind === 'ios_app';
    const creds = ios ? await getAppStoreCredentials() : await getPlayCredentials();
    const link = await one(db, 'SELECT status, last_sync_at, last_error FROM app_links WHERE site_id = ?', site.id).catch(() => null);
    steps.push(
      step('store_account', `Connect ${ios ? 'App Store Connect' : 'Google Play'}`, Boolean(creds), {
        detail: 'Once for every app on the account.',
        href: '/settings?tab=integrations',
      })
    );
    steps.push(step('store_app', 'Link the app', Boolean(link), { detail: ios ? 'Its Apple ID or App Store link.' : 'Its package name.', href: `${base}/settings` }));
    steps.push(
      step('store_sync', 'First sync', Boolean(link?.last_sync_at) && link?.status !== 'error', {
        detail: link?.status === 'error' ? link.last_error : 'Runs every evening, or press Sync now in settings.',
        href: `${base}/settings`,
      })
    );
  }

  const required = steps.filter((s) => !s.optional);
  const doneRequired = required.filter((s) => s.status === 'done').length;
  return {
    kind,
    steps,
    done: steps.filter((s) => s.status === 'done').length,
    total: steps.length,
    complete: doneRequired === required.length,
    next: steps.find((s) => s.status === 'todo' || s.status === 'waiting') || null,
  };
}

/**
 * Look for this product's tracking snippet in a page's HTML: the script tag
 * itself, or a loader that sets data-site in JavaScript. Exported for tests.
 */
export function findSnippet(html, { siteId, appHost }) {
  const s = String(html || '');
  const host = String(appHost || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  const hasScript = host ? s.includes(`${host}/t.js`) : /\/t\.js\b/.test(s);
  if (!hasScript) return { found: false };
  const ids = [...s.matchAll(/data-site['"]?\s*[,=:]\s*['"]?(\d+)/g)].map((m) => Number(m[1]));
  if (!ids.length) return { found: true, siteMatches: null };
  return { found: true, siteMatches: ids.includes(Number(siteId)), siteIds: [...new Set(ids)] };
}

/** Fetch the product's home page and look for the snippet. */
export async function checkInstall(site, { appUrl, fetchImpl = fetch } = {}) {
  const domain = String(site.domain || '').replace(/^https?:\/\//, '').split('/')[0];
  if (!domain || !domain.includes('.')) return { ok: false, reason: 'no_domain', message: 'This product has no web address to check.' };
  const url = `https://${domain}/`;
  let res;
  try {
    res = await fetchImpl(url, {
      redirect: 'follow',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AnalyticsInstallCheck/1.0)' },
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    return { ok: false, url, reason: 'unreachable', message: `Could not open ${url}: ${err?.message || err}` };
  }
  if (!res.ok) return { ok: false, url, reason: 'http_error', message: `${url} answered HTTP ${res.status}.` };
  const html = (await res.text()).slice(0, 1_500_000);
  const found = findSnippet(html, { siteId: site.id, appHost: appUrl });
  if (!found.found) {
    return {
      ok: false,
      url,
      reason: 'not_found',
      message: `The snippet is not in the page at ${url}. If a tag manager or a script adds it, open the site once and the first visit will confirm it.`,
    };
  }
  if (found.siteMatches === false) {
    return {
      ok: false,
      url,
      reason: 'wrong_site',
      message: `The snippet is there but for product ${found.siteIds.join(', ')}, not ${site.id}. Copy this product's snippet.`,
    };
  }
  return { ok: true, url, reason: 'found', message: `Found the snippet on ${url}. Visits show up within a minute of someone opening the site.` };
}
