import { withAuth } from '@/lib/withAuth';
import { getDb } from '@/lib/db';
import { MAX_PROMPTS, getGrowthKeys, connectedEngines } from '@/lib/ai-visibility';
import { getGrowthSettings, runPrompt } from '@/lib/growth-sync';

/**
 * AI prompts to track. POST { prompts: [...] } adds; POST { id, run: true }
 * asks that prompt on every connected engine now; PATCH { id, active };
 * DELETE ?id= removes it and its answers.
 */
export default withAuth(async function handler(req, res) {
  const db = await getDb();
  const site = await db.prepare('SELECT id, user_id, name, domain, kind FROM sites WHERE id = ? AND user_id = ?').get(req.query.id, req.user.userId);
  if (!site) return res.status(404).json({ error: 'Product not found' });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

  if (req.method === 'POST' && body.run) {
    const prompt = await db.prepare('SELECT id, prompt FROM ai_prompts WHERE id = ? AND site_id = ?').get(body.id, site.id);
    if (!prompt) return res.status(404).json({ error: 'Prompt not found' });
    const keys = await getGrowthKeys();
    const engines = connectedEngines(keys);
    if (!engines.length) return res.status(400).json({ error: 'Connect at least one AI engine in Settings → Integrations first.' });
    const settings = await getGrowthSettings(db, site);
    const results = await runPrompt(db, site, prompt, engines, keys, settings);
    return res.status(200).json({ ok: true, results: results.map((r) => ({ engine: r.engine, mentioned: !!r.mentioned, cited: !!r.cited, error: r.error })) });
  }

  if (req.method === 'POST') {
    const list = [].concat(body.prompts || body.prompt || [])
      .map((p) => String(p || '').replace(/\s+/g, ' ').trim().slice(0, 300))
      .filter((p) => p.length >= 3);
    if (!list.length) return res.status(400).json({ error: 'Write a question your buyers would ask an AI assistant.' });
    const existing = await db.prepare('SELECT prompt FROM ai_prompts WHERE site_id = ?').all(site.id);
    const have = new Set(existing.map((p) => p.prompt.toLowerCase()));
    const fresh = [...new Set(list)].filter((p) => !have.has(p.toLowerCase()));
    if (existing.length + fresh.length > MAX_PROMPTS) {
      return res.status(400).json({ error: `A product can track up to ${MAX_PROMPTS} prompts.` });
    }
    for (const p of fresh) await db.prepare('INSERT INTO ai_prompts (site_id, prompt) VALUES (?, ?)').run(site.id, p);
    return res.status(200).json({ ok: true, added: fresh.length });
  }

  if (req.method === 'PATCH') {
    await db.prepare('UPDATE ai_prompts SET active = ? WHERE id = ? AND site_id = ?').run(body.active ? 1 : 0, body.id, site.id);
    return res.status(200).json({ ok: true });
  }

  if (req.method === 'DELETE') {
    const id = Number(req.query.promptId || body.id);
    await db.prepare('DELETE FROM ai_answers WHERE prompt_id = ? AND site_id = ?').run(id, site.id);
    await db.prepare('DELETE FROM ai_prompts WHERE id = ? AND site_id = ?').run(id, site.id);
    return res.status(200).json({ ok: true });
  }

  res.setHeader('Allow', 'POST, PATCH, DELETE');
  return res.status(405).json({ error: 'Method not allowed' });
});
