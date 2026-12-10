import { getDb } from '@/lib/db';
import { withAuth } from '@/lib/withAuth';
import { portfolioParams, portfolioSummary } from '@/lib/portfolio';

/** GET /api/portfolio: every product the signed-in user owns, on one sheet. */
export default withAuth(async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const db = await getDb();
    const data = await portfolioSummary(db, req.user.userId, portfolioParams(req.query));
    res.setHeader('Cache-Control', 'private, no-store');
    return res.status(200).json(data);
  } catch (err) {
    console.error('Portfolio API error:', err);
    return res.status(500).json({ error: 'Could not load the portfolio' });
  }
});
