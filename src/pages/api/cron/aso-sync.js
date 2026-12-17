import { getDb } from '@/lib/db';
import { syncAso } from '@/lib/aso';

/** POST with x-cron-secret. Daily after the store sync: App Store keyword ranks and listings. */
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (process.env.CRON_SECRET && req.headers['x-cron-secret'] !== process.env.CRON_SECRET) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const result = await syncAso(await getDb(), { budgetMs: 8 * 60 * 1000 });
    return res.status(200).json({ success: true, ...result, errors: result.errors.slice(0, 20) });
  } catch (err) {
    console.error('ASO sync error:', err?.message || err);
    return res.status(500).json({ error: `ASO sync failed: ${err?.message || err}` });
  }
}
