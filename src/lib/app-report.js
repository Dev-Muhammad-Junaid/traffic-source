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

async function totalsFor(db, siteId, range) {
  return db
    .prepare(
      `SELECT COALESCE(SUM(installs), 0) AS installs, COALESCE(SUM(redownloads), 0) AS redownloads,
              COALESCE(SUM(updates), 0) AS updates, COALESCE(SUM(uninstalls), 0) AS uninstalls,
              COALESCE(SUM(iap_units), 0) AS iap_units, COALESCE(SUM(refunds), 0) AS refunds
       FROM app_daily WHERE site_id = ? AND date BETWEEN ? AND ?`
    )
    .get(siteId, range.from, range.to);
}

export async function appReport(db, site, range, { reviewLimit = REVIEW_LIMIT, countryLimit = 15 } = {}) {
  const link = await db.prepare('SELECT * FROM app_links WHERE site_id = ?').get(site.id);
  const totals = await totalsFor(db, site.id, range);
  const previous = await totalsFor(db, site.id, prevRange(range));

  const daily = await db
    .prepare(
      `SELECT date, installs, redownloads, updates, uninstalls, active_devices, total_installs, iap_units, rating_avg, rating_count
       FROM app_daily WHERE site_id = ? AND date BETWEEN ? AND ? ORDER BY date`
    )
    .all(site.id, range.from, range.to);

  const latest = await db
    .prepare(
      `SELECT date, rating_avg, rating_count FROM app_daily
       WHERE site_id = ? AND rating_avg IS NOT NULL ORDER BY date DESC LIMIT 1`
    )
    .get(site.id);
  const active = await db
    .prepare(
      `SELECT date, active_devices, total_installs FROM app_daily
       WHERE site_id = ? AND active_devices IS NOT NULL ORDER BY date DESC LIMIT 1`
    )
    .get(site.id);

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
    store: link?.store || null,
    link: link
      ? {
          appRef: link.app_ref,
          appName: link.app_name,
          status: link.status,
          lastSyncAt: link.last_sync_at,
          lastError: link.last_error,
        }
      : null,
    totals: {
      ...totals,
      changes: {
        installs: pct(totals.installs, previous.installs),
        uninstalls: pct(totals.uninstalls, previous.uninstalls),
        updates: pct(totals.updates, previous.updates),
      },
      rating: latest ? { average: latest.rating_avg, count: latest.rating_count, date: latest.date } : null,
      activeDevices: active ? { value: active.active_devices, totalInstalls: active.total_installs, date: active.date } : null,
      proceeds,
    },
    daily,
    countries,
    reviews: { period: { count: reviewStats?.n || 0, average: reviewStats?.avg ?? null }, recent: reviews },
    vitals: vitals?.days ? vitals : null,
  };
}

/** App data for the agent API: the last `days` days ending at `now`, or null for other kinds. */
export async function agentApp(db, site, { days = 28, limit = 10, now } = {}) {
  if (site?.kind !== 'ios_app' && site?.kind !== 'android_app') return null;
  const end = now ? new Date(now) : new Date();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  const range = { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
  const r = await appReport(db, site, range, { reviewLimit: limit, countryLimit: limit });
  return {
    range,
    store: r.store,
    app: r.link ? { id: r.link.appRef, name: r.link.appName, last_sync_at: r.link.lastSyncAt, note: r.link.lastError } : null,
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
