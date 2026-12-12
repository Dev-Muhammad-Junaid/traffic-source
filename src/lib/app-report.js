/**
 * Read side for app products: what the Store tab and the agent API show.
 */
const REVIEW_LIMIT = 50;

function prevRange(range) {
  const from = Date.parse(`${range.from}T00:00:00Z`);
  const to = Date.parse(`${range.to}T00:00:00Z`);
  const days = Math.round((to - from) / 86400000) + 1;
  const pTo = new Date(from - 86400000).toISOString().slice(0, 10);
  const pFrom = new Date(from - days * 86400000).toISOString().slice(0, 10);
  return { from: pFrom, to: pTo };
}

const pct = (cur, prev) => (prev ? Math.round(((cur - prev) / prev) * 1000) / 10 : null);

async function totalsFor(db, siteId, range, store = null) {
  return db
    .prepare(
      `SELECT COALESCE(SUM(installs), 0) AS installs, COALESCE(SUM(redownloads), 0) AS redownloads,
              COALESCE(SUM(updates), 0) AS updates, COALESCE(SUM(uninstalls), 0) AS uninstalls,
              COALESCE(SUM(iap_units), 0) AS iap_units, COALESCE(SUM(refunds), 0) AS refunds
       FROM app_daily WHERE site_id = ? AND date BETWEEN ? AND ?${store ? ' AND store = ?' : ''}`
    )
    .get(...[siteId, range.from, range.to, ...(store ? [store] : [])]);
}

const linkView = (l) =>
  l ? { store: l.store, appRef: l.app_ref, appName: l.app_name, status: l.status, lastSyncAt: l.last_sync_at, lastError: l.last_error } : null;

/** Ratings of several stores as one: averaged by number of ratings. */
export function combineRatings(ratings) {
  const known = ratings.filter((r) => r && r.average != null);
  if (!known.length) return null;
  if (known.length === 1) return known[0];
  const weight = known.reduce((n, r) => n + (r.count || 0), 0);
  const average = weight
    ? known.reduce((sum, r) => sum + r.average * (r.count || 0), 0) / weight
    : known.reduce((sum, r) => sum + r.average, 0) / known.length;
  return {
    average: Math.round(average * 100) / 100,
    count: weight,
    date: known.map((r) => r.date).sort().pop(),
  };
}

/**
 * Store data for a product across every store it lists on (one for an iOS or
 * Android app; Chrome Web Store and/or Mac App Store for a browser extension).
 * Totals add the stores up; `stores` has each one on its own.
 */
export async function appReport(db, site, range, { reviewLimit = REVIEW_LIMIT, countryLimit = 15 } = {}) {
  // Chrome first for an extension: it is where most extensions are, and it reports users.
  const ORDER = ['chrome_web_store', 'app_store', 'google_play'];
  const links = (await db.prepare('SELECT * FROM app_links WHERE site_id = ?').all(site.id)).sort(
    (a, b) => ORDER.indexOf(a.store) - ORDER.indexOf(b.store)
  );
  const totals = await totalsFor(db, site.id, range);
  const previous = await totalsFor(db, site.id, prevRange(range));

  // Active devices / users add up across stores (SUM skips stores that don't report them).
  const daily = await db
    .prepare(
      `SELECT date, SUM(installs) AS installs, SUM(redownloads) AS redownloads, SUM(updates) AS updates,
              SUM(uninstalls) AS uninstalls, SUM(active_devices) AS active_devices, SUM(total_installs) AS total_installs,
              SUM(iap_units) AS iap_units
       FROM app_daily WHERE site_id = ? AND date BETWEEN ? AND ? GROUP BY date ORDER BY date`
    )
    .all(site.id, range.from, range.to);
  const dailyByStore = await db
    .prepare(
      `SELECT store, date, installs, active_devices, rating_avg, rating_count
       FROM app_daily WHERE site_id = ? AND date BETWEEN ? AND ? ORDER BY date, store`
    )
    .all(site.id, range.from, range.to);

  const stores = [];
  for (const l of links) {
    const rating = await db
      .prepare(
        `SELECT date, rating_avg, rating_count FROM app_daily
         WHERE site_id = ? AND store = ? AND rating_avg IS NOT NULL ORDER BY date DESC LIMIT 1`
      )
      .get(site.id, l.store);
    const active = await db
      .prepare(
        `SELECT date, active_devices, total_installs FROM app_daily
         WHERE site_id = ? AND store = ? AND active_devices IS NOT NULL ORDER BY date DESC LIMIT 1`
      )
      .get(site.id, l.store);
    // Users at the start of the period, to show growth over it.
    const first = await db
      .prepare(
        `SELECT date, active_devices FROM app_daily
         WHERE site_id = ? AND store = ? AND active_devices IS NOT NULL AND date BETWEEN ? AND ? ORDER BY date LIMIT 1`
      )
      .get(site.id, l.store, range.from, range.to);
    stores.push({
      store: l.store,
      link: linkView(l),
      totals: await totalsFor(db, site.id, range, l.store),
      rating: rating ? { average: rating.rating_avg, count: rating.rating_count, date: rating.date } : null,
      activeDevices: active
        ? {
            value: active.active_devices,
            totalInstalls: active.total_installs,
            date: active.date,
            change: first && first.date !== active.date ? active.active_devices - first.active_devices : null,
          }
        : null,
    });
  }

  const withActive = stores.filter((s) => s.activeDevices);
  const activeDevices = withActive.length
    ? {
        value: withActive.reduce((n, s) => n + (s.activeDevices.value || 0), 0),
        totalInstalls: withActive.some((s) => s.activeDevices.totalInstalls != null)
          ? withActive.reduce((n, s) => n + (s.activeDevices.totalInstalls || 0), 0)
          : null,
        date: withActive.map((s) => s.activeDevices.date).sort().pop(),
        change: withActive.some((s) => s.activeDevices.change != null)
          ? withActive.reduce((n, s) => n + (s.activeDevices.change || 0), 0)
          : null,
      }
    : null;

  const proceeds = await db
    .prepare(
      `SELECT currency, ROUND(SUM(amount), 2) AS amount FROM app_proceeds
       WHERE site_id = ? AND date BETWEEN ? AND ? GROUP BY currency ORDER BY amount DESC`
    )
    .all(site.id, range.from, range.to);

  const countries = await db
    .prepare(
      `SELECT country, SUM(installs) AS installs FROM app_daily_countries
       WHERE site_id = ? AND date BETWEEN ? AND ? GROUP BY country ORDER BY installs DESC LIMIT ?`
    )
    .all(site.id, range.from, range.to, countryLimit);

  const reviews = await db
    .prepare(
      `SELECT store, review_id, rating, title, body, author, territory, app_version, created_at
       FROM app_reviews WHERE site_id = ? ORDER BY created_at DESC LIMIT ?`
    )
    .all(site.id, reviewLimit);
  const reviewStats = await db
    .prepare(
      `SELECT COUNT(*) AS n, ROUND(AVG(rating), 2) AS avg FROM app_reviews
       WHERE site_id = ? AND substr(created_at, 1, 10) BETWEEN ? AND ?`
    )
    .get(site.id, range.from, range.to);

  const vitals = await db
    .prepare(
      `SELECT ROUND(AVG(crash_rate), 5) AS crash_rate, ROUND(AVG(anr_rate), 5) AS anr_rate,
              ROUND(AVG(user_crash_rate), 5) AS user_crash_rate, ROUND(AVG(user_anr_rate), 5) AS user_anr_rate,
              COUNT(*) AS days
       FROM app_vitals WHERE site_id = ? AND date BETWEEN ? AND ?`
    )
    .get(site.id, range.from, range.to);

  return {
    // The first store link, for single-store (iOS / Android) callers.
    store: links[0]?.store || null,
    link: linkView(links[0]),
    stores,
    totals: {
      ...totals,
      changes: {
        installs: pct(totals.installs, previous.installs),
        uninstalls: pct(totals.uninstalls, previous.uninstalls),
        updates: pct(totals.updates, previous.updates),
      },
      rating: combineRatings(stores.map((s) => s.rating)),
      activeDevices,
      proceeds,
    },
    daily,
    dailyByStore,
    countries,
    reviews: { period: { count: reviewStats?.n || 0, average: reviewStats?.avg ?? null }, recent: reviews },
    vitals: vitals?.days ? vitals : null,
  };
}

/** App data for the agent API: the last `days` days ending at `now`, or null for other kinds. */
export async function agentApp(db, site, { days = 28, limit = 10, now } = {}) {
  if (!['ios_app', 'android_app', 'extension'].includes(site?.kind)) return null;
  const end = now ? new Date(now) : new Date();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  const range = { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
  const r = await appReport(db, site, range, { reviewLimit: limit, countryLimit: limit });
  return {
    range,
    store: r.store,
    app: r.link ? { id: r.link.appRef, name: r.link.appName, last_sync_at: r.link.lastSyncAt, note: r.link.lastError } : null,
    // Each store on its own; for an extension listed on Chrome and the Mac App Store, totals add both.
    stores: r.stores.map((s) => ({
      store: s.store,
      app: { id: s.link.appRef, name: s.link.appName, last_sync_at: s.link.lastSyncAt, note: s.link.lastError },
      installs: s.totals.installs,
      rating: s.rating,
      users: s.activeDevices,
    })),
    totals: {
      installs: r.totals.installs,
      installs_change_pct: r.totals.changes.installs,
      redownloads: r.totals.redownloads,
      updates: r.totals.updates,
      uninstalls: r.totals.uninstalls,
      in_app_purchases: r.totals.iap_units,
      refunds: r.totals.refunds,
      proceeds: r.totals.proceeds,
      rating: r.totals.rating,
      active_devices: r.totals.activeDevices,
    },
    countries: r.countries,
    reviews: {
      in_period: r.reviews.period,
      recent: r.reviews.recent.map((v) => ({ rating: v.rating, title: v.title, body: v.body, territory: v.territory, app_version: v.app_version, created_at: v.created_at })),
    },
    vitals: r.vitals,
    daily: r.daily.map((d) => ({ date: d.date, installs: d.installs, uninstalls: d.uninstalls, updates: d.updates })),
  };
}
