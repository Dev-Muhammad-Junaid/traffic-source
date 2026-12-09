/**
 * Channel grouping for sessions (and conversions), including AI assistants as
 * their own channel for AEO/GEO tracking.
 *
 * One ordered rule list drives two renderers:
 *  - classifyChannel()/classifyAiAssistant() in JS, for single rows and tests
 *  - channelSql()/aiAssistantSql() as SQL CASE expressions, so grouping and
 *    filtering run in the database and apply to all historical data (no migration)
 *
 * Order matters: Paid beats everything, AI beats search (gemini.google.com is
 * not Google search), Email beats search (mail.google.com).
 */

export const CHANNELS = {
  AI: 'AI assistants',
  SEARCH: 'Organic search',
  SOCIAL: 'Social',
  EMAIL: 'Email',
  PAID: 'Paid',
  REFERRAL: 'Referral',
  OTHER: 'Other campaigns',
  DIRECT: 'Direct',
};

/**
 * AI assistants. `domains` match the referrer host exactly or as a subdomain;
 * `utm` matches utm_source exactly (case-insensitive). ChatGPT adds
 * utm_source=chatgpt.com to links it cites; Perplexity, Copilot and others do
 * the same with their own names.
 */
export const AI_ASSISTANTS = [
  { name: 'ChatGPT', domains: ['chatgpt.com', 'chat.openai.com'], utm: ['chatgpt.com', 'chatgpt', 'openai', 'chat.openai.com'] },
  { name: 'Perplexity', domains: ['perplexity.ai', 'pplx.ai'], utm: ['perplexity', 'perplexity.ai', 'pplx.ai'] },
  { name: 'Gemini', domains: ['gemini.google.com', 'bard.google.com'], utm: ['gemini', 'gemini.google.com', 'bard'] },
  { name: 'Claude', domains: ['claude.ai'], utm: ['claude', 'claude.ai', 'anthropic'] },
  { name: 'Copilot', domains: ['copilot.microsoft.com', 'copilot.cloud.microsoft', 'copilot.com', 'edgeservices.bing.com'], utm: ['copilot', 'copilot.com', 'copilot.microsoft.com', 'bing_chat'] },
  { name: 'Grok', domains: ['grok.com'], utm: ['grok', 'grok.com', 'x.ai'] },
  { name: 'DeepSeek', domains: ['chat.deepseek.com', 'deepseek.com'], utm: ['deepseek', 'deepseek.com'] },
  { name: 'Meta AI', domains: ['meta.ai'], utm: ['meta.ai', 'meta_ai'] },
  { name: 'Mistral', domains: ['chat.mistral.ai'], utm: ['mistral', 'chat.mistral.ai', 'le_chat'] },
  { name: 'You.com', domains: ['you.com'], utm: ['you.com'] },
  { name: 'Phind', domains: ['phind.com'], utm: ['phind', 'phind.com'] },
  { name: 'Poe', domains: ['poe.com'], utm: ['poe', 'poe.com'] },
  { name: 'Kimi', domains: ['kimi.com', 'kimi.moonshot.cn'], utm: ['kimi'] },
  { name: 'Qwen', domains: ['chat.qwen.ai', 'tongyi.aliyun.com'], utm: ['qwen'] },
];

const PAID_MEDIUMS = ['cpc', 'ppc', 'paid', 'paidsearch', 'paid_search', 'paid-search', 'paid_social', 'paidsocial', 'display', 'cpm', 'cpv', 'banner', 'retargeting'];
const EMAIL_MEDIUMS = ['email', 'e-mail', 'e_mail', 'newsletter'];
const SOCIAL_MEDIUMS = ['social', 'social-network', 'social_media', 'social-media', 'sm', 'organic_social'];
const EMAIL_DOMAINS = ['mail.google.com', 'outlook.live.com', 'outlook.office.com', 'outlook.office365.com', 'mail.yahoo.com', 'mail.proton.me', 'app.fastmail.com', 'mail.aol.com', 'substack.com', 'beehiiv.com', 'buttondown.email'];
// Search engines. `google.` style entries match any country TLD (google.co.uk).
const SEARCH_DOMAINS = ['bing.com', 'duckduckgo.com', 'search.yahoo.com', 'yandex.ru', 'yandex.com', 'baidu.com', 'ecosia.org', 'search.brave.com', 'startpage.com', 'kagi.com', 'qwant.com', 'naver.com', 'seznam.cz', 'yahoo.co.jp'];
const SEARCH_PREFIXES = ['google.'];
const SEARCH_UTM = ['google', 'bing', 'duckduckgo', 'yahoo', 'yandex', 'baidu', 'ecosia', 'brave', 'kagi'];
const SOCIAL_DOMAINS = ['facebook.com', 'fb.com', 'instagram.com', 't.co', 'twitter.com', 'x.com', 'linkedin.com', 'lnkd.in', 'reddit.com', 'youtube.com', 'youtu.be', 'pinterest.com', 'tiktok.com', 'threads.net', 'threads.com', 'bsky.app', 'mastodon.social', 'news.ycombinator.com', 'producthunt.com', 'medium.com', 'dev.to', 'quora.com', 'discord.com', 'telegram.org', 't.me', 'whatsapp.com', 'snapchat.com', 'tumblr.com', 'vk.com', 'weibo.com'];
const SOCIAL_UTM = ['facebook', 'fb', 'instagram', 'ig', 'twitter', 'x', 'linkedin', 'reddit', 'youtube', 'pinterest', 'tiktok', 'threads', 'bluesky', 'mastodon', 'hackernews', 'hn', 'producthunt', 'medium', 'discord', 'telegram', 'whatsapp'];

// ───── JS classifier ─────

function hostMatches(host, domains) {
  return domains.some((d) => host === d || host.endsWith('.' + d));
}

function hostMatchesPrefix(host, prefixes) {
  return prefixes.some((p) => host.startsWith(p) || host.includes('.' + p));
}

function norm(value) {
  return String(value || '').trim().toLowerCase();
}

function normHost(value) {
  return norm(value).replace(/^www\./, '');
}

export function classifyAiAssistant({ referrer_domain, utm_source } = {}) {
  const host = normHost(referrer_domain);
  const utm = norm(utm_source);
  // utm_source first (it is explicit), then the referrer, same as the SQL.
  if (utm) {
    for (const a of AI_ASSISTANTS) if (a.utm.includes(utm)) return a.name;
  }
  if (host) {
    for (const a of AI_ASSISTANTS) if (hostMatches(host, a.domains)) return a.name;
  }
  return null;
}

export function classifyChannel({ referrer_domain, utm_source, utm_medium } = {}) {
  const host = normHost(referrer_domain);
  const utm = norm(utm_source);
  const medium = norm(utm_medium);

  if (medium && PAID_MEDIUMS.includes(medium)) return CHANNELS.PAID;
  if (classifyAiAssistant({ referrer_domain, utm_source })) return CHANNELS.AI;
  if ((medium && EMAIL_MEDIUMS.includes(medium)) || utm === 'email' || utm === 'newsletter' || (host && hostMatches(host, EMAIL_DOMAINS))) return CHANNELS.EMAIL;
  if (medium && SOCIAL_MEDIUMS.includes(medium)) return CHANNELS.SOCIAL;
  if (medium === 'organic' || (utm && SEARCH_UTM.includes(utm) && !medium)) return CHANNELS.SEARCH;
  if (host && (hostMatches(host, SEARCH_DOMAINS) || hostMatchesPrefix(host, SEARCH_PREFIXES))) return CHANNELS.SEARCH;
  if (utm && SOCIAL_UTM.includes(utm)) return CHANNELS.SOCIAL;
  if (host && hostMatches(host, SOCIAL_DOMAINS)) return CHANNELS.SOCIAL;
  if (utm) return CHANNELS.OTHER;
  if (host) return CHANNELS.REFERRAL;
  return CHANNELS.DIRECT;
}

// ───── SQL renderer ─────
// All values below are constants from this file, never user input; quote() still escapes.

function quote(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function inList(expr, values) {
  return `${expr} IN (${values.map(quote).join(', ')})`;
}

function sqlParts(alias = '') {
  const p = alias ? `${alias}.` : '';
  // Strip a leading www. so "www.perplexity.ai" matches "perplexity.ai".
  const host = `(CASE WHEN LOWER(COALESCE(${p}referrer_domain, '')) LIKE 'www.%' THEN SUBSTR(LOWER(${p}referrer_domain), 5) ELSE LOWER(COALESCE(${p}referrer_domain, '')) END)`;
  const utm = `LOWER(TRIM(COALESCE(${p}utm_source, '')))`;
  const medium = `LOWER(TRIM(COALESCE(${p}utm_medium, '')))`;
  const hostIn = (domains) => '(' + domains.map((d) => `${host} = ${quote(d)} OR ${host} LIKE ${quote('%.' + d)}`).join(' OR ') + ')';
  const hostPrefix = (prefixes) => '(' + prefixes.map((x) => `${host} LIKE ${quote(x + '%')} OR ${host} LIKE ${quote('%.' + x + '%')}`).join(' OR ') + ')';
  return { host, utm, medium, hostIn, hostPrefix };
}

/** SQL expression yielding the assistant name, or NULL. */
export function aiAssistantSql(alias = '') {
  const { utm, hostIn } = sqlParts(alias);
  const whens = [];
  for (const a of AI_ASSISTANTS) {
    whens.push(`WHEN ${inList(utm, a.utm)} THEN ${quote(a.name)}`);
  }
  for (const a of AI_ASSISTANTS) {
    whens.push(`WHEN ${hostIn(a.domains)} THEN ${quote(a.name)}`);
  }
  return `(CASE ${whens.join(' ')} ELSE NULL END)`;
}

/** SQL expression yielding the channel group name. Mirrors classifyChannel(). */
export function channelSql(alias = '') {
  const { host, utm, medium, hostIn, hostPrefix } = sqlParts(alias);
  return `(CASE
    WHEN ${inList(medium, PAID_MEDIUMS)} THEN ${quote(CHANNELS.PAID)}
    WHEN ${aiAssistantSql(alias)} IS NOT NULL THEN ${quote(CHANNELS.AI)}
    WHEN ${inList(medium, EMAIL_MEDIUMS)} OR ${inList(utm, ['email', 'newsletter'])} OR (${host} != '' AND ${hostIn(EMAIL_DOMAINS)}) THEN ${quote(CHANNELS.EMAIL)}
    WHEN ${inList(medium, SOCIAL_MEDIUMS)} THEN ${quote(CHANNELS.SOCIAL)}
    WHEN ${medium} = 'organic' OR (${inList(utm, SEARCH_UTM)} AND ${medium} = '') THEN ${quote(CHANNELS.SEARCH)}
    WHEN ${host} != '' AND (${hostIn(SEARCH_DOMAINS)} OR ${hostPrefix(SEARCH_PREFIXES)}) THEN ${quote(CHANNELS.SEARCH)}
    WHEN ${inList(utm, SOCIAL_UTM)} THEN ${quote(CHANNELS.SOCIAL)}
    WHEN ${host} != '' AND ${hostIn(SOCIAL_DOMAINS)} THEN ${quote(CHANNELS.SOCIAL)}
    WHEN ${utm} != '' THEN ${quote(CHANNELS.OTHER)}
    WHEN ${host} != '' THEN ${quote(CHANNELS.REFERRAL)}
    ELSE ${quote(CHANNELS.DIRECT)}
  END)`;
}

export const CHANNEL_NAMES = Object.values(CHANNELS);
export const AI_ASSISTANT_NAMES = AI_ASSISTANTS.map((a) => a.name);
