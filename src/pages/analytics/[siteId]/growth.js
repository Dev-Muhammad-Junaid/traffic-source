import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import Link from 'next/link';
import { pageTitle } from '@/lib/brand';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { useSites } from '@/hooks/useSites';
import { UpdatesChart, RankingChart, AiTrendChart } from '@/components/growth/GrowthCharts';

const VIEWS = [
  { key: 'overview', label: 'Overview' },
  { key: 'search', label: 'Search', web: true },
  { key: 'site', label: 'Site & index', web: true },
  { key: 'ai', label: 'AI answers' },
  { key: 'links', label: 'Links & listings' },
  { key: 'setup', label: 'Setup' },
];

const num = (n) => (n == null ? '—' : Number(n).toLocaleString('en-US'));
const signedPct = (n) => (n == null ? '—' : `${n > 0 ? '+' : ''}${n}%`);
const pos = (p) => (p == null || !p ? '—' : Number(p).toFixed(1));
const day = (iso) => (iso ? new Date(String(iso).replace(' ', 'T') + (String(iso).length <= 10 ? 'T00:00:00Z' : '')).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
// Average position: a lower number is a better ranking, so a drop in the number is a move up.
const positionMove = (change) => (change == null ? '—' : change === 0 ? 'No change' : change < 0 ? `Up ${Math.abs(change)}` : `Down ${change}`);
const pctOf = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null);

function path(url) {
  try {
    const u = new URL(url);
    return u.pathname + u.search || '/';
  } catch {
    return url;
  }
}

async function send(url, method, body) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Something went wrong');
  return json;
}

export default function GrowthPage() {
  const router = useRouter();
  const { siteId } = router.query;
  const { sites } = useSites();
  const site = sites?.find((s) => String(s.id) === String(siteId));
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const view = String(router.query.view || 'overview');

  const load = useCallback(async () => {
    if (!siteId) return;
    const res = await fetch(`/api/sites/${siteId}/growth`);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return setError(body.error || 'Could not load growth data');
    setError('');
    setData(body);
  }, [siteId]);

  useEffect(() => {
    load();
  }, [load]);

  const isWeb = data?.site?.kind === 'website';
  const views = VIEWS.filter((v) => !v.web || isWeb);
  const go = (key) => router.replace({ pathname: router.pathname, query: { ...router.query, view: key } }, undefined, { shallow: true, scroll: false });
  const act = async (fn, done) => {
    setError('');
    setNote('');
    try {
      const r = await fn();
      if (done) setNote(typeof done === 'function' ? done(r) : done);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <>
      <Head><title>{pageTitle('Growth', site?.name)}</title></Head>
      <DashboardLayout siteId={siteId} siteName={site?.name} siteDomain={site?.domain} flush>
        {!data && !error && <div className="loading-inline"><div className="loading-spinner" /></div>}
        {data && (
          <>
            <nav className="sp-growth-nav sp-chips" aria-label="Growth views">
              {views.map((v) => (
                <button key={v.key} type="button" className="sp-chip" aria-pressed={view === v.key} onClick={() => go(v.key)}>
                  {v.label}
                </button>
              ))}
            </nav>
            {(error || note) && (
              <div style={{ padding: '16px 24px 0' }}>
                {error && <div className="sp-notice is-error" role="alert">{error}</div>}
                {note && <div className="sp-notice" role="status">{note}</div>}
              </div>
            )}
            {view === 'overview' && <Overview data={data} go={go} />}
            {view === 'search' && isWeb && <SearchView data={data} siteId={siteId} act={act} />}
            {view === 'site' && isWeb && <SiteView data={data} siteId={siteId} act={act} />}
            {view === 'ai' && <AiView data={data} siteId={siteId} act={act} />}
            {view === 'links' && <LinksView data={data} siteId={siteId} act={act} />}
            {view === 'setup' && <SetupView data={data} siteId={siteId} act={act} />}
          </>
        )}
        {!data && error && <div className="sp-notice is-error" role="alert" style={{ margin: 24 }}>{error}</div>}
      </DashboardLayout>
    </>
  );
}

// ───── shared pieces ─────

function Section({ title, kicker, actions, children, id }) {
  return (
    <section className="sp-section" id={id} style={{ borderTop: '1px solid var(--rule)' }}>
      <div className="sp-section-head">
        <div>
          {kicker && <div className="sp-kicker">{kicker}</div>}
          <h2 className="sp-h2">{title}</h2>
        </div>
        {actions && <div className="sp-row-actions">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value, change, note, lowerIsBetter }) {
  const good = change == null ? null : lowerIsBetter ? change < 0 : change > 0;
  return (
    <div className="sp-stat">
      <span className="sp-meta sp-muted">{label}</span>
      <b>{value}</b>
      {change != null && change !== 0 && <span className={`sp-meta ${good ? 'sp-up' : 'sp-down'}`}>{signedPct(change)} vs previous 28 days</span>}
      {note && <span className="sp-meta sp-muted">{note}</span>}
    </div>
  );
}

function Empty({ children }) {
  return <p className="sp-muted" style={{ margin: 0 }}>{children}</p>;
}

function Table({ cols, rows, empty = 'Nothing here yet.' }) {
  if (!rows?.length) return <Empty>{empty}</Empty>;
  return (
    <div className="sp-table-wrap">
      <table className="sp-table">
        <thead>
          <tr>{cols.map((c) => <th key={c.key} className={c.num ? 'is-num' : undefined}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id || r.key || i}>
              {cols.map((c) => <td key={c.key} className={c.num ? 'is-num' : undefined}>{c.render ? c.render(r) : r[c.key]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PageUrl({ url }) {
  return <a className="sp-link sp-url" href={url} target="_blank" rel="noreferrer" title={url}>{path(url)}</a>;
}

function Tone({ tone, children }) {
  const label = children || { bad: 'Watch', good: 'Good', info: 'Note', fail: 'Fix', warn: 'Improve', pass: 'OK' }[tone];
  return <span className={`sp-tone is-${tone}`}>{label}</span>;
}

// ───── overview ─────

function Overview({ data, go }) {
  const s = data.search;
  const ai = data.ai;
  const idx = data.index;
  const links = data.links;
  const hasSearch = s?.linked && !s.empty;
  const nb = hasSearch ? s.brand : null;
  const auth = links.authority;
  return (
    <>
      <div className="sp-stats" style={{ borderBottom: '1px solid var(--rule)' }}>
        {hasSearch && (
          <>
            <Stat label="Non-branded search clicks" value={num(nb.current.nonBranded.clicks)} change={nb.non_branded_clicks_pct} note={`${num(nb.current.branded.clicks)} branded`} />
            <Stat label="Keywords on page one" value={num(s.keywords.page1)} change={pctOf(s.keywords.page1, s.keywords.page1_prev)} note={`${num(s.keywords.top3)} in the top 3`} />
          </>
        )}
        <Stat label="Visits from AI assistants" value={num(ai.referrals.sessions)} change={ai.referrals.change_pct} note="Last 28 days" />
        <Stat
          label="AI answers that name you"
          value={ai.summary.answers ? `${ai.summary.mention_rate}%` : '—'}
          note={ai.summary.answers ? `Cited in ${ai.summary.citation_rate}% · ${ai.summary.answers} answers` : 'Add prompts in AI answers'}
        />
        {idx?.total ? <Stat label="Pages indexed" value={`${num(idx.indexed)} / ${num(idx.inspected)}`} note={`${num(idx.total)} known URLs`} /> : null}
        {auth && (auth.domain_rating != null || auth.page_rank != null) ? (
          <Stat
            label={auth.domain_rating != null ? 'Domain Rating by Ahrefs' : 'Open PageRank'}
            value={auth.domain_rating != null ? num(auth.domain_rating) : auth.page_rank}
            note={links.bing.referring_domains ? `${num(links.bing.referring_domains)} referring domains (Bing)` : auth.opr_referring_domains != null ? `${num(auth.opr_referring_domains)} referring domains` : null}
          />
        ) : links.bing.referring_domains ? (
          <Stat label="Referring domains (Bing)" value={num(links.bing.referring_domains)} note={`${num(links.bing.backlinks)} links`} />
        ) : null}
      </div>

      <Section title="What changed" kicker="This week">
        {data.digest.length ? (
          <ul className="sp-growth-digest">
            {data.digest.map((d, i) => (
              <li key={i}>
                <Tone tone={d.tone} />
                <span>{d.text}</span>
                <button type="button" className="sp-link sp-meta" style={{ background: 'none', border: 0, cursor: 'pointer' }} onClick={() => go(d.section === 'index' || d.section === 'checks' ? 'site' : d.section)}>
                  Open
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Nothing notable yet. The first full reading comes after the daily run has checked the site, its links and your AI prompts.</Empty>
        )}
      </Section>

      {hasSearch && (
        <Section title="Search clicks and Google updates" kicker={`Search Console · shaded bands are Google ranking updates`} actions={<button type="button" className="btn btn-secondary btn-sm" onClick={() => go('search')}>Search detail</button>}>
          <UpdatesChart series={s.series.slice(-120)} updates={s.updates} metric="clicks" label="Clicks" />
          <UpdateTable updates={s.updates.slice(0, 4)} />
        </Section>
      )}

      <Sources data={data} go={go} />
    </>
  );
}

function Sources({ data, go }) {
  const src = data.sources;
  const isWeb = data.site.kind === 'website';
  const rows = [
    isWeb && { key: 'gsc', name: 'Google Search Console', on: src.gsc, gives: 'Rankings, clicks, update impact, index coverage', href: `/analytics/${data.site.id}/gsc` },
    isWeb && { key: 'bing', name: 'Bing Webmaster', on: src.bing, gives: 'Backlinks and referring domains (free)', href: `/analytics/${data.site.id}/bing` },
    isWeb && { key: 'psi', name: 'PageSpeed Insights key', on: src.pagespeed, gives: 'Speed and Core Web Vitals', href: '/settings?tab=integrations#growth' },
    { key: 'ahrefs', name: 'Ahrefs free API key', on: src.ahrefs, gives: 'Domain Rating', href: '/settings?tab=integrations#growth' },
    { key: 'opr', name: 'Open PageRank key', on: src.openpagerank, gives: 'Authority score and referring domains', href: '/settings?tab=integrations#growth' },
    { key: 'ai', name: 'AI engines', on: src.engines.length > 0, gives: src.engines.length ? src.engines.join(', ') : 'ChatGPT, Perplexity, Gemini, Claude answers', href: '/settings?tab=integrations#growth' },
  ].filter(Boolean);
  return (
    <Section title="Data sources" kicker="What feeds this tab" actions={<button type="button" className="btn btn-secondary btn-sm" onClick={() => go('setup')}>Setup</button>}>
      <Table
        cols={[
          { key: 'name', label: 'Source', render: (r) => <Link className="sp-link" href={r.href}>{r.name}</Link> },
          { key: 'on', label: 'Status', render: (r) => <span className={r.on ? 'sp-status-ok' : 'sp-status-wait'}>{r.on ? 'Connected' : 'Not connected'}</span> },
          { key: 'gives', label: 'Gives you' },
        ]}
        rows={rows}
      />
    </Section>
  );
}

function UpdateTable({ updates }) {
  const verdict = { hit: ['bad', 'Dropped'], gain: ['good', 'Gained'], steady: ['info', 'Steady'], mixed: ['info', 'Mixed'] };
  return (
    <div style={{ marginTop: 16 }}>
      <Table
        empty="No Google ranking updates in the data window yet."
        cols={[
          { key: 'title', label: 'Google update', render: (u) => <a className="sp-link" href={u.url} target="_blank" rel="noreferrer">{u.title}</a> },
          { key: 'dates', label: 'Dates', render: (u) => `${day(u.begins_at)} – ${u.ends_at ? day(u.ends_at) : 'rolling out'}` },
          {
            key: 'clicks',
            label: 'Clicks/day',
            num: true,
            render: (u) =>
              u.impact?.status !== 'ok' ? '—' : u.impact.before.clicks_per_day < 2 ? <span className="sp-muted" title="Under two clicks a day before the update: too few to judge">{signedPct(u.impact.clicks_pct)}*</span> : signedPct(u.impact.clicks_pct),
          },
          { key: 'impr', label: 'Impressions/day', num: true, render: (u) => (u.impact?.status === 'ok' ? signedPct(u.impact.impressions_pct) : '—') },
          { key: 'pos', label: 'Rankings', num: true, render: (u) => (u.impact?.status === 'ok' ? positionMove(u.impact.position_change) : '—') },
          {
            key: 'v',
            label: 'Effect',
            render: (u) =>
              u.verdict ? (
                <Tone tone={verdict[u.verdict][0]}>{u.impact.rolling ? `So far: ${verdict[u.verdict][1]}` : verdict[u.verdict][1]}</Tone>
              ) : (
                <span className="sp-meta sp-muted">{u.impact?.status === 'waiting' || u.impact?.rolling ? 'Measuring' : 'Not enough data'}</span>
              ),
          },
        ]}
        rows={updates}
      />
      <p className="sp-meta sp-muted" style={{ marginTop: 10 }}>
        Daily averages for the 14 days before an update against the 14 days after it ends (or since it began, while it rolls out). Rankings show how many places the
        average position moved. * Under two clicks a day before: too few to judge, so impressions decide the effect. Mixed means clicks and impressions moved opposite ways. Updates before your Search Console history starts show as not enough data.
      </p>
    </div>
  );
}

// ───── search ─────

function SearchView({ data, siteId, act }) {
  const s = data.search;
  if (!s?.linked) {
    return (
      <Section title="Connect Search Console" kicker="Search">
        <p>Rankings, Google update impact and index coverage come from Search Console.</p>
        <Link className="btn btn-primary" href={`/analytics/${siteId}/gsc`}>Link Search Console</Link>
      </Section>
    );
  }
  if (s.empty) return <Section title="Waiting for Search Console data" kicker="Search"><Empty>The first sync is still running.</Empty></Section>;
  const b = s.brand;
  const run = () => act(() => send(`/api/sites/${siteId}/growth/run`, 'POST', { step: 'search' }), (r) => `Search data refreshed; ${r.inspected} URLs inspected.`);
  return (
    <>
      <Section
        title="Google updates"
        kicker={`From Google's Search Status Dashboard · data through ${day(s.window.current.to)}`}
        actions={<button type="button" className="btn btn-secondary btn-sm" onClick={run}>Refresh search data</button>}
      >
        <div className="sp-meta sp-muted" style={{ marginBottom: 6 }}>Clicks per day</div>
        <UpdatesChart series={s.series} updates={s.updates} metric="clicks" label="Clicks" small />
        <div className="sp-meta sp-muted" style={{ margin: '14px 0 6px' }}>Impressions per day</div>
        <UpdatesChart series={s.series} updates={s.updates} metric="impressions" label="Impressions" small />
        <UpdateTable updates={s.updates} />
      </Section>

      <Section title="Keywords by ranking position" kicker="Weekly · every keyword with impressions, by its average position">
        <RankingChart distribution={s.distribution} />
        <p className="sp-meta sp-muted" style={{ marginTop: 10 }}>
          {num(s.keywords.ranking)} keywords had impressions in the last 28 days (was {num(s.keywords.ranking_prev)}). Growth shows as taller bars with
          more of each bar in the top bands.
        </p>
      </Section>

      <Section title="Branded and non-branded" kicker={`Brand terms: ${b.terms.join(', ') || 'none set'} · change them in Setup`}>
        <Table
          cols={[
            { key: 'name', label: '' },
            { key: 'clicks', label: 'Clicks', num: true, render: (r) => num(r.cur.clicks) },
            { key: 'cp', label: 'Change', num: true, render: (r) => signedPct(pctOf(r.cur.clicks, r.prev.clicks)) },
            { key: 'impr', label: 'Impressions', num: true, render: (r) => num(r.cur.impressions) },
            { key: 'ip', label: 'Change', num: true, render: (r) => signedPct(pctOf(r.cur.impressions, r.prev.impressions)) },
            { key: 'q', label: 'Keywords', num: true, render: (r) => num(r.cur.queries) },
          ]}
          rows={[
            { key: 'nb', name: 'Non-branded (people who did not know you)', cur: b.current.nonBranded, prev: b.previous.nonBranded },
            { key: 'b', name: 'Branded (people looking for you)', cur: b.current.branded, prev: b.previous.branded },
          ]}
        />
        <p className="sp-meta sp-muted" style={{ marginTop: 10 }}>Non-branded clicks are the real measure of SEO growth; branded clicks follow your marketing and word of mouth.</p>
      </Section>

      <div className="sp-growth-grid">
        <section className="sp-section">
          <h2 className="sp-h2" style={{ marginBottom: 14 }}>Pages losing traffic</h2>
          <Table
            empty="No page lost a meaningful share of its search traffic."
            cols={[
              { key: 'page', label: 'Page', render: (r) => <PageUrl url={r.page} /> },
              { key: 'c', label: 'Clicks', num: true, render: (r) => `${num(r.clicks)} ← ${num(r.prev_clicks)}` },
              { key: 'i', label: 'Impr.', num: true, render: (r) => signedPct(r.impression_change_pct) },
            ]}
            rows={s.pages.decaying}
          />
          <p className="sp-meta sp-muted" style={{ marginTop: 10 }}>Refresh these first: update facts and dates, answer the questions the page now ranks for, and add internal links.</p>
        </section>
        <section className="sp-section">
          <h2 className="sp-h2" style={{ marginBottom: 14 }}>Pages gaining traffic</h2>
          <Table
            empty="No page gained a meaningful share yet."
            cols={[
              { key: 'page', label: 'Page', render: (r) => <PageUrl url={r.page} /> },
              { key: 'c', label: 'Clicks', num: true, render: (r) => `${num(r.clicks)} ← ${num(r.prev_clicks)}` },
              { key: 'i', label: 'Impr.', num: true, render: (r) => signedPct(r.impression_change_pct) },
            ]}
            rows={s.pages.growing}
          />
        </section>
      </div>

      <Section title="Pages closest to page one" kicker={`Keywords in positions 4–20 · last 28 days${s.pairs_through ? ` to ${day(s.pairs_through)}` : ''}`}>
        <Table
          empty="Shown after the weekly query-and-page refresh (or Refresh search data)."
          cols={[
            { key: 'page', label: 'Page', render: (r) => <PageUrl url={r.page} /> },
            { key: 'k', label: 'Keywords', num: true, render: (r) => num(r.keywords) },
            { key: 'i', label: 'Impressions', num: true, render: (r) => num(r.impressions) },
            { key: 'q', label: 'Top keywords (position)', render: (r) => r.queries.map((q) => `${q.query} (${pos(q.position)})`).join(' · ') },
          ]}
          rows={s.striking}
        />
        <p className="sp-meta sp-muted" style={{ marginTop: 10 }}>These pages already rank; better titles, a section that answers each keyword, and links from your strongest pages move them up fastest.</p>
      </Section>

      <Section title="Keyword cannibalization" kicker="Two or more of your pages splitting the same keyword">
        <Table
          empty="No keyword is split between your pages."
          cols={[
            { key: 'query', label: 'Keyword' },
            { key: 'i', label: 'Impressions', num: true, render: (r) => num(r.impressions) },
            { key: 'p', label: 'Pages (share of impressions, position)', render: (r) => r.pages.map((p) => `${path(p.page)} (${p.share}%, ${pos(p.position)})`).join(' · ') },
          ]}
          rows={s.cannibalization}
        />
        <p className="sp-meta sp-muted" style={{ marginTop: 10 }}>Pick one page per keyword: merge the weaker page into it, or change its focus and link it to the main one.</p>
      </Section>

      <Section title="Top non-branded keywords" kicker="Last 28 days" actions={<Link className="btn btn-secondary btn-sm" href={`/analytics/${siteId}/gsc`}>All keywords</Link>}>
        <Table
          cols={[
            { key: 'query', label: 'Keyword' },
            { key: 'impressions', label: 'Impressions', num: true, render: (r) => num(r.impressions) },
            { key: 'clicks', label: 'Clicks', num: true, render: (r) => num(r.clicks) },
            { key: 'position', label: 'Position', num: true, render: (r) => pos(r.position) },
          ]}
          rows={s.top_non_branded}
        />
      </Section>
    </>
  );
}

// ───── site & index ─────

function SiteView({ data, siteId, act }) {
  const c = data.checks;
  const idx = data.index;
  const runChecks = () => act(() => send(`/api/sites/${siteId}/growth/run`, 'POST', { step: 'checks' }), (r) => `Checked the site: ${r.sitemap} sitemap URLs found.`);
  const runIndex = () => act(() => send(`/api/sites/${siteId}/growth/run`, 'POST', { step: 'search' }), (r) => `Inspected ${r.inspected} URLs.`);
  const speed = c?.speed;
  return (
    <>
      <Section
        title="Site checks"
        kicker={c ? `Checked ${day(c.date)} · reruns weekly` : 'Not checked yet'}
        actions={<button type="button" className="btn btn-secondary btn-sm" onClick={runChecks}>Run checks now</button>}
      >
        {c ? (
          <ul className="sp-growth-digest">
            {c.findings.map((f, i) => (
              <li key={i}>
                <Tone tone={f.level === 'info' ? 'info' : f.level} />
                <span>
                  <strong style={{ fontWeight: 600 }}>{f.area}.</strong> {f.text}
                  {f.fix && <span className="sp-muted"> {f.fix}</span>}
                </span>
                <span />
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Run the checks to see crawler access, sitemap, structured data and speed.</Empty>
        )}
      </Section>

      {c?.robots?.crawlers && (
        <Section title="Search and AI crawler access" kicker={`From ${c.origin}/robots.txt`}>
          <Table
            cols={[
              { key: 'token', label: 'Crawler' },
              { key: 'owner', label: 'Company' },
              { key: 'role', label: 'Used for', render: (r) => ({ search: 'Search & AI answers', user: 'Opening pages for a user', training: 'Model training only' }[r.role]) },
              { key: 'allowed', label: 'Access', render: (r) => <span className={r.allowed ? 'sp-status-ok' : r.role === 'training' ? 'sp-status-wait' : 'sp-status-bad'}>{r.allowed ? 'Allowed' : 'Blocked'}</span> },
              { key: 'note', label: 'What it affects', render: (r) => <span className="sp-muted">{r.note}</span> },
            ]}
            rows={c.robots.crawlers}
          />
          {c.robots.signals?.length > 0 && <p className="sp-meta sp-muted" style={{ marginTop: 10 }}>Content signals: {c.robots.signals.join(' · ')}</p>}
        </Section>
      )}

      <Section title="Speed and Core Web Vitals" kicker="PageSpeed Insights · mobile · home page">
        {!c && <Empty>Shown after the first site check.</Empty>}
        {speed?.skipped === 'no_key' && (
          <Empty>
            Add a free PageSpeed Insights key in <Link className="sp-link" href="/settings?tab=integrations#growth">Settings → Integrations</Link>. Google no longer answers keyless requests reliably.
          </Empty>
        )}
        {speed?.error && <div className="sp-notice is-error">{speed.error}</div>}
        {speed?.performance != null && (
          <div className="sp-stats">
            <Stat label="Performance" value={Math.round(speed.performance * 100)} />
            <Stat label="SEO" value={speed.seo == null ? '—' : Math.round(speed.seo * 100)} />
            <Stat label="Accessibility" value={speed.accessibility == null ? '—' : Math.round(speed.accessibility * 100)} />
            <Stat
              label={speed.field ? `Real users (${speed.field_source})` : 'Lab LCP'}
              value={speed.field ? `${((speed.field.lcp_ms || 0) / 1000).toFixed(1)}s` : `${((speed.lab.lcp_ms || 0) / 1000).toFixed(1)}s`}
              note={speed.field ? `LCP · INP ${speed.field.inp_ms ?? '—'}ms · CLS ${speed.field.cls ?? '—'}` : 'Not enough Chrome users for real-user data yet'}
            />
          </div>
        )}
      </Section>

      <Section
        title="Index coverage"
        kicker={idx?.total ? `URL Inspection API · ${num(idx.inspected)} of ${num(idx.total)} inspected${idx.last_inspected_at ? ` · last ${day(idx.last_inspected_at)}` : ''}` : 'URL Inspection API'}
        actions={data.sources.gsc ? <button type="button" className="btn btn-secondary btn-sm" onClick={runIndex}>Inspect a batch now</button> : null}
      >
        {!data.sources.gsc && <Empty>Link Search Console to check which pages Google has indexed.</Empty>}
        {data.sources.gsc && !idx?.total && <Empty>Run the site checks first: they read the sitemap, then up to 40 URLs a day are inspected (Google allows 2,000 a day).</Empty>}
        {idx?.total > 0 && (
          <>
            <Table
              cols={[
                { key: 'label', label: 'State' },
                { key: 'count', label: 'URLs', num: true, render: (r) => num(r.count) },
                { key: 'fix', label: 'What to do', render: (r) => <span className="sp-muted">{r.fix || ''}</span> },
              ]}
              rows={idx.groups.sort((a, b) => b.count - a.count)}
            />
            {idx.problems.length > 0 && (
              <div style={{ marginTop: 20 }}>
                <Table
                  cols={[
                    { key: 'url', label: 'Not indexed', render: (r) => <PageUrl url={r.url} /> },
                    { key: 'label', label: 'Reason', render: (r) => r.error ? `Error: ${r.error}` : r.coverage_state || r.label },
                    { key: 's', label: 'In sitemap', render: (r) => (r.in_sitemap ? 'Yes' : 'No') },
                    { key: 'crawl', label: 'Last crawl', render: (r) => (r.last_crawl_at ? day(r.last_crawl_at) : 'Never') },
                  ]}
                  rows={idx.problems}
                />
              </div>
            )}
          </>
        )}
      </Section>
    </>
  );
}

// ───── AI answers ─────

function AiView({ data, siteId, act }) {
  const ai = data.ai;
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(null);
  const [running, setRunning] = useState(null);
  const connected = ai.engines.filter((e) => e.connected);
  const add = (prompts) => act(() => send(`/api/sites/${siteId}/growth/prompts`, 'POST', { prompts }), (r) => `Added ${r.added} prompt${r.added === 1 ? '' : 's'}.`).then(() => setDraft(''));
  const runOne = async (id) => {
    setRunning(id);
    await act(() => send(`/api/sites/${siteId}/growth/prompts`, 'POST', { id, run: true }), (r) => {
      const named = r.results.filter((x) => x.mentioned).length;
      const errors = r.results.filter((x) => x.error).map((x) => `${x.engine}: ${x.error}`);
      return `Asked ${r.results.length} engine${r.results.length === 1 ? '' : 's'}; ${named} named you.${errors.length ? ` ${errors.join(' · ')}` : ''}`;
    });
    setRunning(null);
  };
  const remove = (id) => act(() => send(`/api/sites/${siteId}/growth/prompts?promptId=${id}`, 'DELETE'));
  const ref = ai.referrals;
  return (
    <>
      <Section title="Visits from AI assistants" kicker="Your tracker · last 28 days">
        <div className="sp-stats" style={{ marginBottom: 18 }}>
          <Stat label="Visits" value={num(ref.sessions)} change={ref.change_pct} />
          <Stat label="Visitors" value={num(ref.visitors)} />
        </div>
        <div className="sp-growth-grid" style={{ borderTop: 0, background: 'transparent', gap: 24 }}>
          <Table
            empty="No visits from AI assistants yet."
            cols={[
              { key: 'assistant', label: 'Assistant' },
              { key: 'sessions', label: 'Visits', num: true, render: (r) => num(r.sessions) },
              { key: 'bounce_rate', label: 'Bounce', num: true, render: (r) => `${r.bounce_rate}%` },
            ]}
            rows={ref.by_assistant}
          />
          <Table
            empty="No landing pages yet."
            cols={[
              { key: 'path', label: 'Landing page' },
              { key: 'assistant', label: 'From' },
              { key: 'sessions', label: 'Visits', num: true, render: (r) => num(r.sessions) },
            ]}
            rows={ref.landing_pages}
          />
        </div>
      </Section>

      <Section title="AI answers" kicker={`The questions buyers ask · asked weekly with live web search${connected.length ? ` on ${connected.map((e) => e.label).join(', ')}` : ''}`}>
        {!connected.length && (
          <div className="sp-notice" style={{ marginBottom: 16 }}>
            Connect at least one engine in <Link className="sp-link" href="/settings?tab=integrations#growth">Settings → Integrations</Link>. Each engine uses your own API key.
          </div>
        )}
        {ai.summary.answers > 0 && (
          <>
            <Table
              cols={[
                { key: 'label', label: 'Engine' },
                { key: 'answers', label: 'Answers', num: true },
                { key: 'mention_rate', label: 'Names you', num: true, render: (r) => `${r.mention_rate}%` },
                { key: 'citation_rate', label: 'Cites your pages', num: true, render: (r) => `${r.citation_rate}%` },
                { key: 'avg_rank', label: 'Your place among brands named', num: true, render: (r) => (r.avg_rank == null ? '—' : `#${r.avg_rank}`) },
              ]}
              rows={ai.summary.engines}
            />
            <div style={{ marginTop: 18 }}><AiTrendChart trend={ai.trend} /></div>
          </>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            add(draft.split('\n'));
          }}
          style={{ marginTop: 20 }}
        >
          <label className="sp-meta sp-muted" htmlFor="prompt-draft">Add prompts, one per line (up to {ai.max_prompts})</label>
          <textarea
            id="prompt-draft"
            className="sp-input"
            rows={3}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={'best free analytics tool for small websites\nhow do I track AI traffic to my site'}
            style={{ width: '100%', marginTop: 6, fontFamily: 'inherit' }}
          />
          <div className="sp-row-actions" style={{ marginTop: 8 }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={!draft.trim()}>Add prompts</button>
            {ai.suggestions.length > 0 && <span className="sp-meta sp-muted">From your search keywords:</span>}
            {ai.suggestions.map((s) => (
              <button key={s} type="button" className="sp-chip" onClick={() => add([s])}>+ {s}</button>
            ))}
          </div>
        </form>

        <div style={{ marginTop: 20 }}>
          <Table
            empty="No prompts yet. Write the questions someone would ask ChatGPT before buying what you make."
            cols={[
              {
                key: 'prompt',
                label: 'Prompt',
                render: (p) => (
                  <button type="button" className="sp-link" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer', font: 'inherit' }} onClick={() => setOpen(open === p.id ? null : p.id)}>
                    {p.prompt}
                  </button>
                ),
              },
              ...ai.engines.filter((e) => e.connected || data.ai.prompts.some((p) => p.answers.some((a) => a.engine === e.key))).map((e) => ({
                key: e.key,
                label: e.label,
                render: (p) => {
                  const a = p.answers.find((x) => x.engine === e.key);
                  if (!a) return <span className="sp-meta sp-muted">Next run</span>;
                  if (a.error) return <span className="sp-meta sp-down" title={a.error}>Error</span>;
                  return (
                    <span className={`sp-pill ${a.mentioned ? 'is-yes' : 'is-no'}`} title={`${day(a.date)}${a.competitors.length ? ` · names ${a.competitors.join(', ')}` : ''}`}>
                      {a.cited ? 'Cited' : a.mentioned ? 'Named' : 'Not named'}
                      {a.rank ? ` · #${a.rank}` : ''}
                    </span>
                  );
                },
              })),
              {
                key: 'actions',
                label: '',
                render: (p) => (
                  <span className="sp-row-actions" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                    <button type="button" className="btn btn-secondary btn-sm" disabled={!connected.length || running === p.id} onClick={() => runOne(p.id)}>
                      {running === p.id ? 'Asking…' : 'Ask now'}
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => remove(p.id)} aria-label={`Remove ${p.prompt}`}>Remove</button>
                  </span>
                ),
              },
            ]}
            rows={ai.prompts}
          />
          {open && <AnswerDetail prompt={ai.prompts.find((p) => p.id === open)} engines={ai.engines} />}
        </div>
      </Section>

      <div className="sp-growth-grid">
        <section className="sp-section">
          <h2 className="sp-h2" style={{ marginBottom: 6 }}>Sites AI cites instead of you</h2>
          <p className="sp-meta sp-muted" style={{ margin: '0 0 14px' }}>Get listed, reviewed or mentioned on these; AI answers lean on them.</p>
          <Table
            empty="Shown once prompts have answers."
            cols={[
              { key: 'domain', label: 'Site' },
              { key: 'answers', label: 'Answers citing it', num: true },
            ]}
            rows={ai.summary.top_sources}
          />
        </section>
        <section className="sp-section">
          <h2 className="sp-h2" style={{ marginBottom: 6 }}>Competitors named</h2>
          <p className="sp-meta sp-muted" style={{ margin: '0 0 14px' }}>Add competitors in Setup to count them.</p>
          <Table
            empty="No competitor named yet."
            cols={[
              { key: 'name', label: 'Competitor' },
              { key: 'answers', label: 'Answers naming it', num: true },
            ]}
            rows={ai.summary.competitors}
          />
        </section>
      </div>
    </>
  );
}

function AnswerDetail({ prompt, engines }) {
  if (!prompt) return null;
  return (
    <div style={{ marginTop: 16, display: 'grid', gap: 16 }}>
      {prompt.answers.map((a) => (
        <div key={a.engine}>
          <div className="sp-meta" style={{ marginBottom: 6 }}>
            {engines.find((e) => e.key === a.engine)?.label} · {day(a.date)}
            {a.competitors.length ? ` · names ${a.competitors.join(', ')}` : ''}
          </div>
          {a.error ? <div className="sp-notice is-error">{a.error}</div> : <div className="sp-answer">{a.answer}</div>}
          {a.citations.length > 0 && (
            <p className="sp-meta sp-muted" style={{ marginTop: 6 }}>
              Sources: {a.citations.map((c, i) => (
                <span key={i}>{i ? ' · ' : ''}<a className="sp-link" href={c.url} target="_blank" rel="noreferrer">{c.domain}</a></span>
              ))}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

// ───── links & listings ─────

function LinksView({ data, siteId, act }) {
  const l = data.links;
  const auth = l.authority;
  const isWeb = data.site.kind === 'website';
  const [form, setForm] = useState({ name: '', url: '' });
  const addListing = (name, url) => act(() => send(`/api/sites/${siteId}/growth/listings`, 'POST', { name, url }), 'Listing added.').then(() => setForm({ name: '', url: '' }));
  const update = (id, patch) => act(() => send(`/api/sites/${siteId}/growth/listings`, 'PUT', { id, ...patch }));
  const remove = (id) => act(() => send(`/api/sites/${siteId}/growth/listings?listingId=${id}`, 'DELETE'));
  const check = () => act(() => send(`/api/sites/${siteId}/growth/listings`, 'POST', { check: true }), (r) => `Checked ${r.checked} listing${r.checked === 1 ? '' : 's'}.`);
  const runLinks = () => act(() => send(`/api/sites/${siteId}/growth/run`, 'POST', { step: 'links' }), (r) => (r.notes.length ? `Done, with notes: ${r.notes.join(' · ')}` : 'Links and authority refreshed.'));
  const checkLabel = { live: 'Links to you', mention: 'Mentions you, no link', no_link: 'No link found', not_found: 'Page gone', blocked: 'Site blocks checks', error: 'Could not load' };
  return (
    <>
      {isWeb && (
        <Section
          title="Authority and backlinks"
          kicker={auth ? `Updated ${day(auth.date)} · weekly` : 'Weekly'}
          actions={<button type="button" className="btn btn-secondary btn-sm" onClick={runLinks}>Refresh now</button>}
        >
          <div className="sp-stats" style={{ marginBottom: 18 }}>
            <Stat label="Domain Rating by Ahrefs" value={auth?.domain_rating ?? '—'} note={auth?.domain_rating_prev != null ? `Was ${auth.domain_rating_prev} a month ago` : data.sources.ahrefs ? null : 'Add a free Ahrefs API key'} />
            <Stat label="Open PageRank (0–10)" value={auth?.page_rank ?? '—'} note={auth?.opr_referring_domains != null ? `${num(auth.opr_referring_domains)} referring domains (Common Crawl)` : data.sources.openpagerank ? null : 'Add a free Open PageRank key'} />
            <Stat label="Referring domains (Bing)" value={data.sources.bing ? num(l.bing.referring_domains) : '—'} note={data.sources.bing ? `${num(l.bing.backlinks)} links · ${l.bing.deep_link_pct ?? '—'}% to inner pages` : 'Link Bing Webmaster'} />
          </div>
          <p className="sp-meta sp-muted" style={{ margin: '0 0 18px' }}>
            Domain Rating and PageRank are third-party estimates; Google does not use them. They are useful as a trend and to compare sites. Links from relevant sites
            that send real visitors (below) matter more than the score.
          </p>
          <div className="sp-growth-grid" style={{ borderTop: 0, background: 'transparent', gap: 24 }}>
            <div>
              <div className="sp-meta sp-muted" style={{ marginBottom: 8 }}>Referring domains (Bing)</div>
              <Table
                empty={data.sources.bing ? 'Bing reports no backlinks for this site yet.' : 'Link Bing Webmaster to see backlinks.'}
                cols={[
                  { key: 'domain', label: 'Domain', render: (r) => <a className="sp-link" href={`https://${r.domain}`} target="_blank" rel="noreferrer">{r.domain}</a> },
                  { key: 'links', label: 'Links', num: true },
                  { key: 'first', label: 'First seen', render: (r) => day(r.first_seen_at) },
                ]}
                rows={l.bing.domains}
              />
            </div>
            <div>
              <div className="sp-meta sp-muted" style={{ marginBottom: 8 }}>Most-linked pages</div>
              <Table
                empty="None yet."
                cols={[
                  { key: 'url', label: 'Page', render: (r) => <PageUrl url={r.url} /> },
                  { key: 'links', label: 'Links', num: true },
                ]}
                rows={l.bing.top_targets}
              />
            </div>
          </div>
        </Section>
      )}

      <Section title="Sites sending you visitors" kicker="Referral traffic · last 28 days · links that actually work">
        <Table
          empty="No referral visits in the last 28 days."
          cols={[
            { key: 'domain', label: 'Site', render: (r) => <>{r.domain} {r.is_new && <span className="sp-pill is-yes">New</span>}</> },
            { key: 'sessions', label: 'Visits', num: true, render: (r) => num(r.sessions) },
            { key: 'first', label: 'First visit from it', render: (r) => day(r.first_seen) },
          ]}
          rows={l.referrers}
        />
      </Section>

      <Section
        title="Listings and profiles"
        kicker="Directories, review sites and launch sites: they bring links, and AI answers cite them"
        actions={l.listings.some((x) => x.url) ? <button type="button" className="btn btn-secondary btn-sm" onClick={check}>Check links now</button> : null}
      >
        <form
          className="sp-field-row"
          onSubmit={(e) => {
            e.preventDefault();
            addListing(form.name, form.url);
          }}
          style={{ marginBottom: 14 }}
        >
          <div className="form-group">
            <label className="sp-meta sp-muted" htmlFor="listing-name">Name</label>
            <input id="listing-name" className="sp-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Product Hunt" />
          </div>
          <div className="form-group">
            <label className="sp-meta sp-muted" htmlFor="listing-url">Your listing URL (optional)</label>
            <input id="listing-url" className="sp-input" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://www.producthunt.com/products/…" />
          </div>
          <button type="submit" className="btn btn-primary btn-sm" disabled={!form.name.trim()}>Add</button>
        </form>
        {l.listing_suggestions.length > 0 && (
          <div className="sp-row-actions" style={{ marginBottom: 16 }}>
            <span className="sp-meta sp-muted">Common for this kind of product:</span>
            {l.listing_suggestions.map((s) => (
              <button key={s.name} type="button" className="sp-chip" onClick={() => addListing(s.name, '')}>+ {s.name}</button>
            ))}
          </div>
        )}
        <Table
          empty="No listings yet."
          cols={[
            { key: 'name', label: 'Listing', render: (r) => (r.url ? <a className="sp-link" href={r.url} target="_blank" rel="noreferrer">{r.name}</a> : r.name) },
            {
              key: 'status',
              label: 'Status',
              render: (r) => (
                <select className="sp-select" value={r.status} onChange={(e) => update(r.id, { status: e.target.value })} aria-label={`Status of ${r.name}`}>
                  <option value="todo">To do</option>
                  <option value="submitted">Submitted</option>
                  <option value="live">Live</option>
                </select>
              ),
            },
            {
              key: 'url',
              label: 'Listing URL',
              render: (r) => (
                <input
                  className="sp-input"
                  defaultValue={r.url || ''}
                  placeholder="Paste when it is live"
                  aria-label={`URL of ${r.name}`}
                  onBlur={(e) => e.target.value.trim() !== (r.url || '') && update(r.id, { url: e.target.value.trim() })}
                  style={{ minWidth: 220 }}
                />
              ),
            },
            {
              key: 'check',
              label: 'Link check',
              render: (r) =>
                r.check_status ? (
                  <span className={r.check_status === 'live' ? 'sp-status-ok' : 'sp-status-wait'} title={r.checked_at ? `Checked ${day(r.checked_at)}` : ''}>
                    {checkLabel[r.check_status] || r.check_status}
                    {r.check_status === 'live' && r.nofollow != null ? (r.nofollow ? ' · nofollow' : ' · followed') : ''}
                  </span>
                ) : (
                  <span className="sp-meta sp-muted">{r.url ? 'Next weekly check' : '—'}</span>
                ),
            },
            { key: 'x', label: '', render: (r) => <button type="button" className="btn btn-secondary btn-sm" onClick={() => remove(r.id)} aria-label={`Remove ${r.name}`}>Remove</button> },
          ]}
          rows={l.listings}
        />
        <p className="sp-meta sp-muted" style={{ marginTop: 10 }}>
          Nofollow links (most directories and Reddit) pass little ranking value but still bring visitors and show up in AI answers. Followed links from relevant sites build authority.
        </p>
      </Section>
    </>
  );
}

// ───── setup ─────

function SetupView({ data, siteId, act }) {
  const [form, setForm] = useState({ brand_terms: data.settings.brand_terms, competitors: data.settings.competitors });
  const save = (e) => {
    e.preventDefault();
    act(() => send(`/api/sites/${siteId}/growth`, 'PUT', form), 'Saved.');
  };
  return (
    <>
      <Section title="Brand and competitors" kicker="Used to split branded searches and to read AI answers">
        <form onSubmit={save} style={{ display: 'grid', gap: 16, maxWidth: 720 }}>
          <div>
            <label className="sp-meta sp-muted" htmlFor="brand-terms">Brand terms, comma separated</label>
            <input id="brand-terms" className="sp-input" style={{ width: '100%', marginTop: 6 }} value={form.brand_terms} onChange={(e) => setForm({ ...form, brand_terms: e.target.value })} placeholder="widgetsflow, widgets flow" />
            <p className="sp-meta sp-muted" style={{ marginTop: 6 }}>Searches containing any of these count as branded. Include common misspellings.</p>
          </div>
          <div>
            <label className="sp-meta sp-muted" htmlFor="competitors">Competitors, one per line, as Name | domain</label>
            <textarea id="competitors" className="sp-input" rows={4} style={{ width: '100%', marginTop: 6, fontFamily: 'inherit' }} value={form.competitors} onChange={(e) => setForm({ ...form, competitors: e.target.value })} placeholder={'Plausible | plausible.io\nFathom | usefathom.com'} />
          </div>
          <div><button type="submit" className="btn btn-primary btn-sm">Save</button></div>
        </form>
      </Section>
      <Sources data={data} go={() => {}} />
      <Section title="Do you need Ahrefs or Semrush?" kicker="Short answer: not yet">
        <ul className="sp-list">
          <li><span><strong>Your own rankings and clicks:</strong> Search Console is the source of truth, and this tab already turns it into rankings, decay, cannibalization and update impact. Ahrefs and Semrush estimate the same numbers from their own crawlers.</span><span /></li>
          <li><span><strong>Domain Rating:</strong> Ahrefs gives it free through its API with a free key, shown here weekly. Semrush&apos;s Authority Score needs its $500/month API plan.</span><span /></li>
          <li><span><strong>Backlinks:</strong> Bing Webmaster (free) is wired in. Ahrefs Webmaster Tools is free for your own verified sites and worth checking monthly by hand; its link index is larger than Bing&apos;s.</span><span /></li>
          <li><span><strong>Where paid tools earn their cost:</strong> competitor keyword research and content gaps. A month of Ahrefs Lite ($129) or Semrush Pro when you plan a content push is enough; there is no need for a standing subscription at this size.</span><span /></li>
          <li><span><strong>AI visibility:</strong> paid AEO trackers run the same kind of prompts as the AI answers view here, at $100+ a month. Here you pay only the engines&apos; own API costs.</span><span /></li>
        </ul>
      </Section>
    </>
  );
}
