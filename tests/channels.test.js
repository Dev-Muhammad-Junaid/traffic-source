import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb, seedUserAndSite, mockReqRes } from './helpers/db';
import { classifyChannel, classifyAiAssistant, channelSql, aiAssistantSql, CHANNELS } from '@/lib/channels';
import { buildSessionFilters } from '@/lib/session-filters';

let client;
let authUser = null;
vi.mock('@/lib/db', () => ({ getDb: async () => client }));
vi.mock('@/lib/auth', () => ({ getAuthUser: () => authUser }));

const tokens = await import('@/lib/agent-tokens');
const { default: summaryHandler } = await import('@/pages/api/agent/summary');
const { default: overviewHandler } = await import('@/pages/api/analytics/[siteId]/overview');

// [referrer_domain, utm_source, utm_medium, channel, assistant]
const CASES = [
  ['chatgpt.com', null, null, CHANNELS.AI, 'ChatGPT'],
  [null, 'chatgpt.com', null, CHANNELS.AI, 'ChatGPT'],
  ['chat.openai.com', null, null, CHANNELS.AI, 'ChatGPT'],
  ['www.perplexity.ai', null, null, CHANNELS.AI, 'Perplexity'],
  [null, 'perplexity', null, CHANNELS.AI, 'Perplexity'],
  ['gemini.google.com', null, null, CHANNELS.AI, 'Gemini'],
  ['claude.ai', null, null, CHANNELS.AI, 'Claude'],
  ['copilot.microsoft.com', null, null, CHANNELS.AI, 'Copilot'],
  ['edgeservices.bing.com', null, null, CHANNELS.AI, 'Copilot'],
  ['grok.com', null, null, CHANNELS.AI, 'Grok'],
  ['chat.deepseek.com', null, null, CHANNELS.AI, 'DeepSeek'],
  ['www.meta.ai', null, null, CHANNELS.AI, 'Meta AI'],
  ['chat.mistral.ai', null, null, CHANNELS.AI, 'Mistral'],
  ['you.com', null, null, CHANNELS.AI, 'You.com'],
  [null, 'CHATGPT.COM', null, CHANNELS.AI, 'ChatGPT'],
  // utm_source wins over the referrer when they disagree
  ['claude.ai', 'perplexity', null, CHANNELS.AI, 'Perplexity'],
  // paid beats AI
  ['chatgpt.com', 'chatgpt.com', 'cpc', CHANNELS.PAID, 'ChatGPT'],
  ['www.google.com', null, null, CHANNELS.SEARCH, null],
  ['google.co.uk', null, null, CHANNELS.SEARCH, null],
  ['www.bing.com', null, null, CHANNELS.SEARCH, null],
  ['duckduckgo.com', null, null, CHANNELS.SEARCH, null],
  ['search.brave.com', null, null, CHANNELS.SEARCH, null],
  [null, 'google', null, CHANNELS.SEARCH, null],
  [null, 'google', 'cpc', CHANNELS.PAID, null],
  [null, 'newsletter', 'email', CHANNELS.EMAIL, null],
  ['mail.google.com', null, null, CHANNELS.EMAIL, null],
  ['t.co', null, null, CHANNELS.SOCIAL, null],
  ['www.linkedin.com', null, null, CHANNELS.SOCIAL, null],
  ['lm.facebook.com', null, null, CHANNELS.SOCIAL, null],
  ['news.ycombinator.com', null, null, CHANNELS.SOCIAL, null],
  [null, 'linkedin', null, CHANNELS.SOCIAL, null],
  [null, 'partner-blog', 'referral', CHANNELS.OTHER, null],
  ['dribbble.com', null, null, CHANNELS.REFERRAL, null],
  // lookalikes must not match
  ['notchatgpt.com', null, null, CHANNELS.REFERRAL, null],
  ['claude.ai.example.com', null, null, CHANNELS.REFERRAL, null],
  [null, null, null, CHANNELS.DIRECT, null],
  ['', '', '', CHANNELS.DIRECT, null],
];

describe('channel classification', () => {
  it.each(CASES)('%s / %s / %s → %s', (referrer_domain, utm_source, utm_medium, channel, assistant) => {
    expect(classifyChannel({ referrer_domain, utm_source, utm_medium })).toBe(channel);
    expect(classifyAiAssistant({ referrer_domain, utm_source })).toBe(assistant);
  });

  it('the SQL CASE agrees with the JS classifier on every case', async () => {
    client = createTestDb();
    const { siteId } = await seedUserAndSite(client);
    const ins = client.raw.prepare(
      `INSERT INTO sessions (id, site_id, visitor_id, referrer_domain, utm_source, utm_medium) VALUES (?, ?, 'v', ?, ?, ?)`
    );
    CASES.forEach(([r, u, m], i) => ins.run(`c${i}`, siteId, r, u, m));
    const rows = client.raw
      .prepare(`SELECT id, referrer_domain, utm_source, utm_medium, ${channelSql()} AS ch, ${aiAssistantSql()} AS ai FROM sessions ORDER BY CAST(SUBSTR(id, 2) AS INTEGER)`)
      .all();
    rows.forEach((row) => {
      expect(row.ch, `channel for ${row.id}`).toBe(classifyChannel(row));
      expect(row.ai, `assistant for ${row.id}`).toBe(classifyAiAssistant(row));
    });
  });

  it('works with a table alias', async () => {
    client = createTestDb();
    const { siteId } = await seedUserAndSite(client);
    client.raw.prepare(`INSERT INTO sessions (id, site_id, visitor_id, referrer_domain) VALUES ('a', ?, 'v', 'perplexity.ai')`).run(siteId);
    const row = client.raw.prepare(`SELECT ${channelSql('s')} AS ch, ${aiAssistantSql('s')} AS ai FROM sessions s`).get();
    expect(row).toEqual({ ch: CHANNELS.AI, ai: 'Perplexity' });
  });

  it('builds channel_group and ai_assistant filters', async () => {
    client = createTestDb();
    const { siteId } = await seedUserAndSite(client);
    const ins = client.raw.prepare(`INSERT INTO sessions (id, site_id, visitor_id, referrer_domain) VALUES (?, ?, 'v', ?)`);
    ins.run('a', siteId, 'chatgpt.com');
    ins.run('b', siteId, 'claude.ai');
    ins.run('c', siteId, 'www.google.com');
    const count = (query) => {
      const f = buildSessionFilters(query, '', { siteId: 999 });
      return client.raw.prepare(`SELECT COUNT(*) AS n FROM sessions WHERE ${f.clauses.join(' AND ') || '1'}`).get(...f.params).n;
    };
    expect(count({ channel_group: CHANNELS.AI })).toBe(2);
    expect(count({ ai_assistant: 'Claude' })).toBe(1);
    expect(count({ channel_group: CHANNELS.SEARCH })).toBe(1);
  });
});

describe('AI traffic in the APIs', () => {
  let siteId, userId, token;
  const session = (id, ref, entry, { utm = null, daysAgo = 1 } = {}) => {
    client.raw
      .prepare(
        `INSERT INTO sessions (id, site_id, visitor_id, started_at, referrer_domain, utm_source, entry_page, page_count, is_bounce, country)
         VALUES (?, ?, ?, datetime('now', ?), ?, ?, ?, 1, 1, 'US')`
      )
      .run(id, siteId, id, `-${daysAgo} days`, ref, utm, entry);
    client.raw
      .prepare(`INSERT INTO page_views (site_id, session_id, visitor_id, pathname, timestamp) VALUES (?, ?, ?, ?, datetime('now', ?))`)
      .run(siteId, id, id, entry, `-${daysAgo} days`);
  };

  beforeEach(async () => {
    client = createTestDb();
    ({ siteId, userId } = await seedUserAndSite(client));
    ({ token } = await tokens.createAgentToken({ siteId, userId, name: 'seo' }));
    session('a', 'chatgpt.com', '/services');
    session('b', null, '/services', { utm: 'chatgpt.com' });
    session('c', 'www.perplexity.ai', '/blog/aeo');
    session('d', 'www.google.com', '/');
    session('e', null, '/');
    session('old', 'claude.ai', '/', { daysAgo: 10 });
  });

  it('agent summary reports channels and AI assistants with landing pages', async () => {
    const { req, res } = mockReqRes({ headers: { authorization: `Bearer ${token}` }, query: { days: '7' } });
    await summaryHandler(req, res);
    expect(res.statusCode).toBe(200);
    const t = res.body.traffic;
    const ch = Object.fromEntries(t.channels.map((c) => [c.channel, c.sessions]));
    expect(ch).toEqual({ [CHANNELS.AI]: 3, [CHANNELS.SEARCH]: 1, [CHANNELS.DIRECT]: 1 });
    expect(t.ai_assistants.sessions).toBe(3);
    expect(t.ai_assistants.previous_sessions).toBe(1);
    expect(t.ai_assistants.change_pct).toBe(200);
    expect(t.ai_assistants.by_assistant.map((a) => [a.assistant, a.sessions])).toEqual([['ChatGPT', 2], ['Perplexity', 1]]);
    expect(t.ai_assistants.landing_pages[0]).toEqual({ path: '/services', assistant: 'ChatGPT', sessions: 2 });
    expect(Array.isArray(t.conversions.by_channel)).toBe(true);
  });

  it('dashboard overview returns channel groups and AI assistants, and filters by them', async () => {
    authUser = { userId };
    let { req, res } = mockReqRes({ query: { siteId: String(siteId), period: '7d' } });
    await overviewHandler(req, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.channels.find((c) => c.name === CHANNELS.AI).sessions).toBe(3);
    expect(res.body.aiAssistants.map((a) => a.name)).toEqual(['ChatGPT', 'Perplexity']);

    ({ req, res } = mockReqRes({ query: { siteId: String(siteId), period: '7d', ai_assistant: 'Perplexity' } }));
    await overviewHandler(req, res);
    expect(res.body.current.sessions).toBe(1);
    expect(res.body.pages.map((p) => p.name)).toEqual(['/blog/aeo']);
  });
});
