import Anthropic from '@anthropic-ai/sdk';
import { withAuth } from '@/lib/withAuth';
import { getGrowthKeys, saveGrowthKey, GROWTH_KEY_NAMES } from '@/lib/ai-visibility';
import { fetchAhrefsDr, fetchOpenPageRank } from '@/lib/growth-links';

const mask = (s) => (s && s.length > 10 ? `${s.slice(0, 4)}…${s.slice(-4)}` : '••••');

/** Check a key with a free call where the service has one, so a typo shows now, not at the next run. */
async function verify(name, value) {
  if (name === 'growth_openai_key') {
    const r = await fetch('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${value}` }, signal: AbortSignal.timeout(15000) });
    if (r.status === 401) throw new Error('OpenAI rejected this key');
  } else if (name === 'growth_gemini_key') {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', { headers: { 'x-goog-api-key': value }, signal: AbortSignal.timeout(15000) });
    if (r.status === 400 || r.status === 401 || r.status === 403) throw new Error('Google rejected this Gemini key');
  } else if (name === 'growth_anthropic_key') {
    try {
      await new Anthropic({ apiKey: value, maxRetries: 0, timeout: 15000 }).models.list({ limit: 1 });
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError) throw new Error('Anthropic rejected this key');
      if (!(err instanceof Anthropic.APIError)) throw err;
    }
  } else if (name === 'growth_ahrefs_key') {
    await fetchAhrefsDr('ahrefs.com', value);
  } else if (name === 'growth_openpagerank_key') {
    await fetchOpenPageRank(['example.com'], value);
  }
}

/** Growth tool keys: GET which are saved (masked), POST { name, value } saves (empty value removes). */
export default withAuth(async function handler(req, res) {
  if (req.method === 'GET') {
    const keys = await getGrowthKeys();
    return res.status(200).json({ keys: Object.fromEntries(GROWTH_KEY_NAMES.map((n) => [n, keys[n] ? mask(keys[n]) : null])) });
  }
  if (req.method === 'POST') {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const name = String(body.name || '');
    if (!GROWTH_KEY_NAMES.includes(name)) return res.status(400).json({ error: 'Unknown key' });
    const value = String(body.value || '').trim();
    if (value && (value.length < 10 || value.length > 400 || /\s/.test(value))) return res.status(400).json({ error: 'That does not look like an API key' });
    try {
      if (value) await verify(name, value);
    } catch (err) {
      return res.status(400).json({ error: err.message || 'The key was rejected' });
    }
    await saveGrowthKey(name, value || null);
    return res.status(200).json({ ok: true });
  }
  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'Method not allowed' });
});
