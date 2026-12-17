import { withAuth } from '@/lib/withAuth';
import { getDb } from '@/lib/db';
import {
  asoReport,
  asoLinks,
  asoTarget,
  addKeywords,
  parseCountries,
  getAsoSettings,
  searchStore,
  suggestTerms,
  rankIn,
  checkRanks,
  refreshListing,
  storeDeepRank,
  MAX_COUNTRIES,
} from '@/lib/aso';

/**
 * GET the ASO report for an iOS app (or an extension's Mac App Store version).
 * POST { action }:
 *  - add { keywords }            track keywords (comma or line separated)
 *  - remove { keyword_id }       stop tracking one
 *  - countries { countries }     up to 10 two-letter storefront codes, first = main
 *  - explore { keyword, country } the live top 12 for any search, not stored,
 *    with the App Store's autocomplete suggestions for it
 *  - check                       read ranks now in the main country
 *  - listing                     re-read title, subtitle and keyword field
 *  - deep { country, ranks: [{ keyword_id, rank, total }] }  deeper ranks read in the browser
 */
export default withAuth(async function handler(req, res) {
  const db = await getDb();
  const site = await db.prepare('SELECT id, user_id, name, domain, kind FROM sites WHERE id = ? AND user_id = ?').get(req.query.id, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Product not found' });

  if (req.method === 'GET') return res.status(200).json(await asoReport(db, site));
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const target = asoTarget(site, await asoLinks(db, site.id));
  if (!target) return res.status(400).json({ error: 'Link this product to its App Store listing first.' });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const settings = await getAsoSettings(db, site);

  try {
    switch (body.action) {
      case 'add': {
        const r = await addKeywords(db, site.id, String(body.keywords || '').slice(0, 4000));
        return res.status(200).json({ ok: true, ...r });
      }
      case 'remove': {
        await db.prepare('DELETE FROM aso_keywords WHERE id = ? AND site_id = ?').run(Number(body.keyword_id), site.id);
        return res.status(200).json({ ok: true });
      }
      case 'countries': {
        const list = parseCountries(body.countries);
        if (!list.length) return res.status(400).json({ error: 'Give at least one two-letter country code, like us.' });
        await db.prepare("UPDATE aso_settings SET countries = ?, updated_at = datetime('now') WHERE site_id = ?").run(list.join(','), site.id);
        return res.status(200).json({ ok: true, countries: list, max: MAX_COUNTRIES });
      }
      case 'explore': {
        const keyword = String(body.keyword || '').trim().slice(0, 80);
        const country = parseCountries([body.country || settings.countries[0]])[0];
        if (!keyword || !country) return res.status(400).json({ error: 'Give a search term and a country.' });
        const results = await searchStore(keyword, country, target.platform);
        // Suggestions are a bonus: a failure there shouldn't lose the results.
        const suggestions = await suggestTerms(keyword, country).catch(() => []);
        return res.status(200).json({ ok: true, keyword, country, rank: rankIn(results, target.app_id), results: results.filter((r) => !r.ad), suggestions });
      }
      case 'check': {
        const r = await checkRanks(db, site, target, { countries: [settings.countries[0]], deadline: Date.now() + 50000 });
        return res.status(200).json({ ok: true, ...r });
      }
      case 'listing': {
        const n = await refreshListing(db, site, target);
        return res.status(200).json({ ok: true, locales: n });
      }
      case 'deep': {
        const country = parseCountries([body.country])[0];
        if (!country || !Array.isArray(body.ranks)) return res.status(400).json({ error: 'Give a country and ranks.' });
        const own = new Set((await db.prepare('SELECT id FROM aso_keywords WHERE site_id = ?').all(site.id)).map((r) => r.id));
        const date = new Date().toISOString().slice(0, 10);
        let saved = 0;
        for (const r of body.ranks.slice(0, 60)) {
          const id = Number(r.keyword_id);
          if (!own.has(id)) continue;
          const rank = r.rank == null ? null : Math.max(1, Math.min(Number(r.rank) || 0, 500)) || null;
          const total = Math.max(0, Math.min(Number(r.total) || 0, 500));
          await storeDeepRank(db, id, country, date, rank, total);
          saved += 1;
        }
        return res.status(200).json({ ok: true, saved });
      }
      default:
        return res.status(400).json({ error: 'Unknown action' });
    }
  } catch (err) {
    return res.status(502).json({ error: err.message || 'That did not work' });
  }
});
