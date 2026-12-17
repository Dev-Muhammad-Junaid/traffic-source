import { syncGrowth } from '@/lib/growth-sync';
import { getDb } from '@/lib/db';
import { buildCheckup, storeCheckup } from '@/lib/checkup';

/** Daily Growth run (Google updates, checks, index, links, listings, AI prompts), then the Checkup. */
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (process.env.CRON_SECRET && req.headers['x-cron-secret'] !== process.env.CRON_SECRET) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    // Shares the cron with the GA4 sync, inside Cloudflare's 15-minute cron limit.
    const result = await syncGrowth({ budgetMs: 10 * 60 * 1000 });
    // Rebuild each user's Checkup from the fresh data, so the page opens on today's reading.
    const db = await getDb();
    for (const u of await db.prepare('SELECT DISTINCT user_id FROM sites').all()) {
      try {
        await storeCheckup(db, u.user_id, await buildCheckup(db, u.user_id));
      } catch (err) {
        result.errors.push(`Checkup: ${err?.message || err}`);
      }
    }
    return res.status(200).json({ success: true, ...result, errors: result.errors.slice(0, 20) });
  } catch (err) {
    console.error('Growth sync error:', err?.message || err);
    return res.status(500).json({ error: `Growth sync failed: ${err?.message || err}` });
  }
}
