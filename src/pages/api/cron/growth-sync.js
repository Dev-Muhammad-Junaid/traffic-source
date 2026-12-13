import { syncGrowth } from '@/lib/growth-sync';

/** Daily Growth run (Google updates, checks, index, links, listings, AI prompts). */
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (process.env.CRON_SECRET && req.headers['x-cron-secret'] !== process.env.CRON_SECRET) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    // Shares the cron with the GA4 sync, inside Cloudflare's 15-minute cron limit.
    const result = await syncGrowth({ budgetMs: 10 * 60 * 1000 });
    return res.status(200).json({ success: true, ...result, errors: result.errors.slice(0, 20) });
  } catch (err) {
    console.error('Growth sync error:', err?.message || err);
    return res.status(500).json({ error: `Growth sync failed: ${err?.message || err}` });
  }
}
