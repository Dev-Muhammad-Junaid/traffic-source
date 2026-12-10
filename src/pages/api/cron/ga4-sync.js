import { syncAllGa4 } from '@/lib/ga4-sync';

/** POST with x-cron-secret. Daily from worker-entry.js; skips sites synced in the last 20h. */
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const cronSecret = req.headers['x-cron-secret'];
  if (process.env.CRON_SECRET && cronSecret !== process.env.CRON_SECRET) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    return res.status(200).json({ success: true, ...(await syncAllGa4()) });
  } catch (err) {
    console.error('GA4 sync error:', err);
    return res.status(500).json({ error: 'GA4 sync failed' });
  }
}
