import { normalizeCalUrl } from './cal';

// /go/<slug> must always land the visitor on Cal.com. A short link sits in
// front of a "Book a call" button, so an error page there loses a booking.
//
// Lookups are kept in memory for a few minutes, which skips the database read
// on a warm Worker. If the database read fails, the last known target is used
// whatever its age, and failing that the CAL_LINK_FALLBACKS setting
// ("slug=https://cal.com/you,other=https://cal.com/you/30min").

const TTL_MS = 5 * 60 * 1000;
const cache = new Map();

export function resetCalLinkCache() {
  cache.clear();
}

/** CAL_LINK_FALLBACKS parsed into slug → target URL. Bad entries are skipped. */
export function parseCalLinkFallbacks(raw) {
  const out = new Map();
  for (const part of String(raw || '').split(',')) {
    const at = part.indexOf('=');
    if (at < 1) continue;
    const slug = part.slice(0, at).trim().toLowerCase();
    const target = normalizeCalUrl(part.slice(at + 1));
    if (slug && target) out.set(slug, target);
  }
  return out;
}

function fallbackFor(slug) {
  const target = parseCalLinkFallbacks(process.env.CAL_LINK_FALLBACKS).get(slug);
  return target ? { site_id: null, slug, target_url: target } : null;
}

/**
 * The short link for a slug: { link, source }. link is null for a slug that
 * does not exist. source is 'cache', 'db', 'stale' or 'fallback'. Throws only
 * when the database fails and nothing else knows the slug.
 */
export async function lookupCalLink(getDb, slug, now = Date.now()) {
  const hit = cache.get(slug);
  if (hit && now - hit.at < TTL_MS) return { link: hit.link, source: 'cache' };

  try {
    const db = await getDb();
    const link =
      (await db
        .prepare('SELECT l.site_id, l.slug, l.target_url FROM cal_links l JOIN sites s ON s.id = l.site_id WHERE l.slug = ?')
        .get(slug)) || null;
    // Unknown slugs are not kept, so a link made a moment ago works at once.
    if (link) cache.set(slug, { link, at: now });
    return { link, source: 'db' };
  } catch (err) {
    if (hit?.link) return { link: hit.link, source: 'stale' };
    const fallback = fallbackFor(slug);
    if (fallback) return { link: fallback, source: 'fallback' };
    throw err;
  }
}
