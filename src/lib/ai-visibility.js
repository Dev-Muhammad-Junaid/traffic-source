/**
 * AI answer tracking (AEO / GEO): ask the AI engines the questions your
 * buyers ask, with live web search on, and record whether the answer names
 * you, cites your pages, which competitors it names, and which sites it
 * cites instead.
 *
 * Each engine is called through its own API with its own key (saved
 * encrypted in Settings). API answers are close to, not identical with, what
 * a signed-in person sees in the consumer apps, so read them as a trend.
 */
import Anthropic from '@anthropic-ai/sdk';
import { getDb } from './db';
import { encrypt, decrypt } from './crypto';
import { fetchWithLimits, assertProviderAvailable, recordCall } from './rate-limit';

export const ENGINES = {
  chatgpt: {
    label: 'ChatGPT',
    provider: 'openai',
    keyName: 'growth_openai_key',
    keyHelp: 'platform.openai.com → API keys',
    defaultModel: 'gpt-6.3-astra',
    cost: 'about $0.02–0.05 an answer ($10 per 1,000 searches plus tokens)',
  },
  perplexity: {
    label: 'Perplexity',
    provider: 'perplexity',
    keyName: 'growth_perplexity_key',
    keyHelp: 'perplexity.ai → Settings → API',
    // The Agent API takes an effort level instead of a Sonar model.
    defaultModel: 'fast',
    cost: 'about $0.01 an answer ($1 per 1,000 fast searches plus tokens)',
  },
  gemini: {
    label: 'Gemini',
    provider: 'gemini',
    keyName: 'growth_gemini_key',
    keyHelp: 'aistudio.google.com → Get API key',
    defaultModel: 'gemini-flash-latest',
    cost: '5,000 grounded searches a month free, then $14 per 1,000',
  },
  claude: {
    label: 'Claude',
    provider: 'anthropic',
    keyName: 'growth_anthropic_key',
    keyHelp: 'platform.claude.com → API keys',
    defaultModel: 'claude-opus-5-5',
    cost: 'about $0.05–0.15 an answer ($10 per 1,000 searches plus tokens)',
  },
};

export const ENGINE_KEYS = Object.keys(ENGINES);

/** Days between two runs of the same prompt on the same engine. */
export const RERUN_DAYS = 7;
/** Prompts a product can track; each runs once a week on every connected engine. */
export const MAX_PROMPTS = 25;

// ───── keys ─────

const OTHER_KEYS = ['growth_pagespeed_key', 'growth_openpagerank_key', 'growth_ahrefs_key'];

export async function getGrowthKeys() {
  const db = await getDb();
  const names = [...ENGINE_KEYS.map((k) => ENGINES[k].keyName), ...OTHER_KEYS];
  const rows = await db.prepare(`SELECT key, value FROM app_settings WHERE key IN (${names.map(() => '?').join(',')})`).all(...names);
  const out = {};
  for (const r of rows) out[r.key] = decrypt(r.value) || null;
  return out;
}

export async function saveGrowthKey(name, value) {
  const db = await getDb();
  if (!value) {
    await db.prepare('DELETE FROM app_settings WHERE key = ?').run(name);
    return;
  }
  await db
    .prepare(
      `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
    .run(name, encrypt(value));
}

export const GROWTH_KEY_NAMES = [...ENGINE_KEYS.map((k) => ENGINES[k].keyName), ...OTHER_KEYS];

/** Engines that have a key saved. */
export function connectedEngines(keys) {
  return ENGINE_KEYS.filter((k) => keys[ENGINES[k].keyName]);
}

// ───── answer analysis ─────

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function firstIndex(text, term) {
  if (!term) return -1;
  const re = new RegExp(`(^|[^a-z0-9])${escapeRe(term.toLowerCase())}(?=$|[^a-z0-9])`, 'i');
  const m = re.exec(text);
  return m ? m.index + m[1].length : -1;
}

export function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return String(url || '').replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].toLowerCase();
  }
}

function citationMatches(c, identifiers) {
  const url = String(c.url || '').toLowerCase();
  const host = hostOf(c.url);
  const title = String(c.title || '').toLowerCase();
  return identifiers.some((id) => {
    if (id.type === 'host') return host === id.value || host.endsWith(`.${id.value}`) || title === id.value;
    return url.includes(id.value);
  });
}

/**
 * What an answer says about you.
 * - mentioned: the answer text names you (a brand term or your domain)
 * - cited: one of the cited sources is your page or store listing
 * - rank: where you are named among you and your competitors (1 = first)
 */
export function analyzeAnswer({ text = '', citations = [] }, { brandTerms = [], identifiers = [], competitors = [] }) {
  const body = String(text).toLowerCase();
  const own = [...brandTerms, ...identifiers.filter((i) => i.type === 'host').map((i) => i.value)];
  const ownAt = own.map((t) => firstIndex(body, t)).filter((i) => i >= 0);
  const mentionedAt = ownAt.length ? Math.min(...ownAt) : -1;
  const cited = citations.some((c) => citationMatches(c, identifiers));

  const named = [];
  for (const comp of competitors) {
    const idx = [firstIndex(body, comp.name), comp.domain ? firstIndex(body, comp.domain) : -1].filter((i) => i >= 0);
    const citedComp = comp.domain && citations.some((c) => citationMatches(c, [{ type: 'host', value: comp.domain }]));
    if (idx.length || citedComp) named.push({ name: comp.name, at: idx.length ? Math.min(...idx) : Infinity });
  }
  const rank = mentionedAt >= 0 ? 1 + named.filter((n) => n.at < mentionedAt).length : null;

  const seen = new Set();
  const sources = [];
  for (const c of citations) {
    const host = c.title && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(c.title) && hostOf(c.url).includes('vertexaisearch') ? c.title.toLowerCase() : hostOf(c.url);
    if (!host || seen.has(c.url)) continue;
    seen.add(c.url);
    sources.push({ url: c.url, title: c.title || null, domain: host.replace(/^www\./, '') });
  }

  return {
    mentioned: mentionedAt >= 0 || cited,
    cited,
    rank,
    competitors: named.map((n) => n.name),
    citations: sources.slice(0, 20),
  };
}

/** Identifiers that mark a citation as yours: your domain, or your store listing IDs. */
export function identifiersFor(site, storeRefs = []) {
  const ids = [];
  if (site.kind === 'website' || site.kind === 'cal_link' || !site.kind) {
    const host = hostOf(/^https?:\/\//.test(site.domain) ? site.domain : `https://${site.domain}`);
    if (host && host !== 'cal.com') ids.push({ type: 'host', value: host });
    if (site.kind === 'cal_link') ids.push({ type: 'url', value: String(site.domain).toLowerCase() });
  }
  for (const ref of storeRefs) if (ref) ids.push({ type: 'url', value: String(ref).toLowerCase() });
  return ids;
}

// ───── engines ─────

async function runOpenAI(prompt, key, model) {
  const res = await fetchWithLimits(
    'openai',
    'https://api.openai.com/v1/responses',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, input: prompt, tools: [{ type: 'web_search' }], include: ['web_search_call.action.sources'] }),
    },
    { retries: 1, timeoutMs: 90000, budgetMs: 100000 }
  );
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message || `OpenAI answered ${res.status}`);
  let text = '';
  const citations = [];
  for (const item of body.output || []) {
    if (item.type === 'web_search_call') {
      for (const s of item.action?.sources || []) if (s.url) citations.push({ url: s.url, title: s.title || null, retrieved: true });
    }
    if (item.type !== 'message') continue;
    for (const part of item.content || []) {
      if (part.type !== 'output_text') continue;
      text += part.text || '';
      for (const a of part.annotations || []) if (a.type === 'url_citation' && a.url) citations.push({ url: a.url, title: a.title || null });
    }
  }
  return { text, citations: citations.filter((c) => !c.retrieved).concat(citations.filter((c) => c.retrieved)) };
}

async function runPerplexity(prompt, key, effort) {
  // Sonar chat completions were retired in September 2026; the Agent API
  // returns a search_results item and a message item.
  const res = await fetchWithLimits(
    'perplexity',
    'https://api.perplexity.ai/v1/agent',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ effort: effort || 'fast', input: prompt }),
    },
    { retries: 1, timeoutMs: 90000, budgetMs: 100000 }
  );
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message || `Perplexity answered ${res.status}`);
  let text = '';
  const citations = [];
  for (const item of body.output || []) {
    if (item.type === 'search_results') {
      for (const r of item.results || []) if (r.url) citations.push({ url: r.url, title: r.title || null });
    } else if (item.type === 'message') {
      for (const part of item.content || []) {
        if (part.type !== 'output_text') continue;
        text += part.text || '';
        for (const a of part.annotations || []) if (a.url) citations.unshift({ url: a.url, title: a.title || null });
      }
    }
  }
  if (!text && body.output_text) text = body.output_text;
  return { text, citations };
}

async function runGemini(prompt, key, model) {
  const res = await fetchWithLimits(
    'gemini',
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], tools: [{ google_search: {} }] }),
    },
    { retries: 1, timeoutMs: 90000, budgetMs: 100000 }
  );
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message || `Gemini answered ${res.status}`);
  const cand = body.candidates?.[0] || {};
  const text = (cand.content?.parts || []).map((p) => p.text || '').join('');
  // Grounding chunks link through a Google redirect; the title is the site's domain.
  const citations = (cand.groundingMetadata?.groundingChunks || [])
    .map((c) => c.web)
    .filter(Boolean)
    .map((w) => ({ url: w.uri, title: w.title || null }));
  return { text, citations };
}

async function runClaude(prompt, key, model) {
  await assertProviderAvailable('anthropic');
  const client = new Anthropic({ apiKey: key, maxRetries: 1, timeout: 120000 });
  const messages = [{ role: 'user', content: prompt }];
  const params = {
    model,
    max_tokens: 8000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 5 }],
    messages,
  };
  let response;
  try {
    response = await client.beta.messages.create(params);
    // A long search turn can pause; send it back unchanged so the server resumes.
    for (let i = 0; i < 3 && response.stop_reason === 'pause_turn'; i++) {
      messages.push({ role: 'assistant', content: response.content });
      response = await client.beta.messages.create({ ...params, messages });
    }
  } catch (err) {
    await recordCall('anthropic', err?.status || 0);
    if (err instanceof Anthropic.AuthenticationError) throw new Error('The Claude API key was rejected');
    if (err instanceof Anthropic.RateLimitError) throw new Error('Claude rate limit reached; the next run retries');
    if (err instanceof Anthropic.APIError) throw new Error(`Claude answered ${err.status}: ${err.message}`);
    throw err;
  }
  await recordCall('anthropic', 200);
  if (response.stop_reason === 'refusal') throw new Error('Claude declined to answer this prompt');

  let text = '';
  const cited = [];
  const retrieved = [];
  for (const block of response.content) {
    if (block.type === 'text') {
      text += block.text;
      for (const c of block.citations || []) if (c.type === 'web_search_result_location' && c.url) cited.push({ url: c.url, title: c.title || null });
    } else if (block.type === 'web_search_tool_result' && Array.isArray(block.content)) {
      for (const r of block.content) if (r.type === 'web_search_result' && r.url) retrieved.push({ url: r.url, title: r.title || null });
    }
  }
  return { text, citations: cited.length ? cited : retrieved };
}

const RUNNERS = { chatgpt: runOpenAI, perplexity: runPerplexity, gemini: runGemini, claude: runClaude };

export async function askEngine(engine, prompt, keys) {
  const def = ENGINES[engine];
  const key = keys[def.keyName];
  if (!key) throw new Error(`${def.label} is not connected`);
  return RUNNERS[engine](prompt, key, def.defaultModel);
}

// ───── summaries ─────

/**
 * Share of voice per engine from the latest answer of each prompt: how many
 * answers name you, cite you, and the sites cited most in your place.
 */
export function summarizeAnswers(latest, { ownDomains = [] } = {}) {
  const byEngine = {};
  const domainCounts = new Map();
  const competitorCounts = new Map();
  for (const a of latest) {
    if (a.error) continue;
    const e = (byEngine[a.engine] ||= { engine: a.engine, answers: 0, mentioned: 0, cited: 0, ranks: [] });
    e.answers += 1;
    if (a.mentioned) e.mentioned += 1;
    if (a.cited) e.cited += 1;
    if (a.rank) e.ranks.push(a.rank);
    const domains = new Set((a.citations || []).map((c) => c.domain));
    for (const d of domains) {
      if (!d || ownDomains.some((o) => d === o || d.endsWith(`.${o}`))) continue;
      domainCounts.set(d, (domainCounts.get(d) || 0) + 1);
    }
    for (const c of a.competitors || []) competitorCounts.set(c, (competitorCounts.get(c) || 0) + 1);
  }
  const engines = Object.values(byEngine).map((e) => ({
    engine: e.engine,
    label: ENGINES[e.engine]?.label || e.engine,
    answers: e.answers,
    mentioned: e.mentioned,
    cited: e.cited,
    mention_rate: e.answers ? Math.round((e.mentioned / e.answers) * 100) : 0,
    citation_rate: e.answers ? Math.round((e.cited / e.answers) * 100) : 0,
    avg_rank: e.ranks.length ? Math.round((e.ranks.reduce((s, r) => s + r, 0) / e.ranks.length) * 10) / 10 : null,
  }));
  const total = engines.reduce((s, e) => s + e.answers, 0);
  return {
    answers: total,
    mention_rate: total ? Math.round((engines.reduce((s, e) => s + e.mentioned, 0) / total) * 100) : null,
    citation_rate: total ? Math.round((engines.reduce((s, e) => s + e.cited, 0) / total) * 100) : null,
    engines,
    top_sources: [...domainCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([domain, answers]) => ({ domain, answers })),
    competitors: [...competitorCounts.entries()].sort((a, b) => b[1] - a[1]).map(([name, answers]) => ({ name, answers })),
  };
}

/** Starter prompts from non-branded search queries: what people already search to find you. */
export function suggestPrompts(queries, { brandCheck, existing = [], limit = 8 } = {}) {
  const have = new Set(existing.map((p) => p.toLowerCase()));
  const out = [];
  for (const q of queries) {
    const text = String(q.query || '').trim();
    if (text.split(/\s+/).length < 3 || (brandCheck && brandCheck(text))) continue;
    if (have.has(text.toLowerCase())) continue;
    out.push(text);
    if (out.length >= limit) break;
  }
  return out;
}
