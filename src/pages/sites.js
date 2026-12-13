import { useCallback, useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import DashboardLayout from '@/components/layout/DashboardLayout';
import ProtectedRoute from '@/components/ProtectedRoute';
import LiveOverview from '@/components/ui/LiveOverview';
import { useAuth } from '@/contexts/AuthContext';
import { invalidateSites } from '@/hooks/useSites';
import { pageTitle } from '@/lib/brand';
import { SITE_KINDS, displayAddress } from '@/lib/site-kinds';
import ProductIcon from '@/components/ui/ProductIcon';
import { CHANNEL_NAMES } from '@/lib/channels';

const PERIODS = [
  { value: '7d', label: '7D' },
  { value: '30d', label: '30D' },
  { value: '90d', label: '90D' },
  { value: '12m', label: '12M' },
];

const COMPARE = [
  { value: 'previous', label: 'Previous period' },
  { value: 'year', label: 'Same dates last year' },
  { value: 'none', label: 'No comparison' },
];

const DEVICES = [
  { value: '', label: 'All devices' },
  { value: 'desktop', label: 'Desktop' },
  { value: 'mobile', label: 'Mobile' },
  { value: 'tablet', label: 'Tablet' },
];

/** The last column for a product without visits in the period. */
function statusText(p) {
  if (p.store) {
    if (!p.store.has_data) return 'Linked · no store data yet';
    const parts = [];
    if (p.store.users != null) parts.push(`${fmt(p.store.users)} users`);
    if (p.store.rating) parts.push(`★ ${p.store.rating.average} (${fmt(p.store.rating.count || 0)})`);
    if (p.store.downloads) parts.push(`${fmt(p.store.downloads)} downloads`);
    return parts.join(' · ') || 'Synced · no downloads in this period';
  }
  if (p.kind === 'cal_link') return p.bookings ? `${fmt(p.bookings)} booking${p.bookings === 1 ? '' : 's'}` : 'Connected · no bookings in this period';
  return 'No visits in this period';
}

// What to type in "Add product" for each kind.
const KIND_HINTS = {
  website: { label: 'Domain', placeholder: 'example.com' },
  extension: { label: 'Chrome Web Store or Mac App Store link', placeholder: 'chromewebstore.google.com/detail/…' },
  cal_link: { label: 'Booking link', placeholder: 'cal.com/you/30min' },
  ios_app: { label: 'App Store link or bundle ID', placeholder: 'apps.apple.com/app/id…' },
  android_app: { label: 'Play Store package', placeholder: 'com.example.app' },
};

const CHANNEL_COLORS = {
  Direct: 'var(--chart-3)',
  'Organic search': 'var(--chart-1)',
  'AI assistants': 'var(--chart-4)',
  Social: 'var(--chart-2)',
  Referral: 'var(--chart-5)',
  Email: 'var(--chart-6)',
  Paid: 'var(--swatch-signal)',
  'Other campaigns': 'var(--rule-table)',
};
const ASSISTANT_COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-4)', 'var(--chart-5)', 'var(--chart-6)', 'var(--chart-3)'];

const QUERY_KEYS = ['period', 'from', 'to', 'compare', 'kind', 'channel_group', 'device', 'exclude_internal'];

const fmt = (n) => (n == null ? '—' : Number(n).toLocaleString('en-US'));

function fmtChange(pct) {
  if (pct === null || pct === undefined) return 'New';
  const sign = pct > 0 ? '+' : pct < 0 ? '−' : '';
  return `${sign}${Math.abs(pct).toLocaleString('en-US', { maximumFractionDigits: 1 })}%`;
}

function fmtDay(iso, withYear = false) {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' });
}

export default function Portfolio() {
  const [live, setLive] = useState(false);

  if (live) {
    return (
      <>
        <Head>
          <title>{pageTitle('Live')}</title>
        </Head>
        <ProtectedRoute>
          <LiveOverview onClose={() => setLive(false)} />
        </ProtectedRoute>
      </>
    );
  }

  return (
    <>
      <Head>
        <title>{pageTitle('Portfolio')}</title>
      </Head>
      <DashboardLayout bare>
        <PortfolioSheet onLive={() => setLive(true)} />
      </DashboardLayout>
    </>
  );
}

function PortfolioSheet({ onLive }) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState({ key: 'sessions', dir: 'desc' });
  const [custom, setCustom] = useState(null);
  const [adding, setAdding] = useState(false);

  // Filters live in the URL so a view can be bookmarked or shared.
  const params = useMemo(() => {
    const p = {};
    for (const key of QUERY_KEYS) {
      const v = router.query[key];
      if (typeof v === 'string' && v) p[key] = v;
    }
    return p;
  }, [router.query]);
  const paramKey = JSON.stringify(params);

  const setParams = useCallback(
    (next) => {
      const query = { ...params, ...next };
      for (const k of Object.keys(query)) if (query[k] === '' || query[k] == null) delete query[k];
      router.replace({ pathname: router.pathname, query }, undefined, { shallow: true });
    },
    [params, router]
  );

  const load = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`/api/portfolio?${new URLSearchParams(JSON.parse(paramKey))}`, { credentials: 'same-origin' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not load the portfolio');
      setData(body);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [paramKey]);

  useEffect(() => {
    if (!router.isReady || authLoading || !user) return;
    load();
  }, [router.isReady, authLoading, user, load]);

  const period = params.from && params.to ? 'custom' : params.period || '30d';
  const compare = params.compare || 'previous';
  const excludeInternal = params.exclude_internal !== '0';

  const products = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    const rows = q
      ? data.products.filter((p) => `${p.name} ${p.domain} ${displayAddress(p.domain, p)} ${p.kind_label}`.toLowerCase().includes(q))
      : [...data.products];
    const dir = sort.dir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      if (sort.key === 'name') return dir * a.name.localeCompare(b.name);
      const av = a[sort.key] ?? -Infinity;
      const bv = b[sort.key] ?? -Infinity;
      return dir * (av - bv) || a.name.localeCompare(b.name);
    });
    return rows;
  }, [data, search, sort]);

  const toggleSort = (key) => setSort((s) => ({ key, dir: s.key === key && s.dir === 'desc' ? 'asc' : 'desc' }));
  const sortMark = (key) => (sort.key === key ? (sort.dir === 'desc' ? ' ↓' : ' ↑') : '');
  const ariaSort = (key) => (sort.key === key ? (sort.dir === 'desc' ? 'descending' : 'ascending') : undefined);

  const win = data?.window;
  const rangeText = win ? `${fmtDay(win.from)} to ${fmtDay(win.to, true)}` : '';
  const kicker = period === 'custom' ? 'Custom range' : `Last ${{ '7d': '7 days', '30d': '30 days', '90d': '90 days', '12m': '12 months' }[period] || '30 days'}`;
  const presentKinds = data ? Object.keys(SITE_KINDS).filter((k) => data.kinds[k]) : [];
  const t = data?.totals;

  const openCustom = () => {
    if (custom) return setCustom(null);
    setCustom({ from: params.from || win?.from || '', to: params.to || win?.to || '' });
  };

  return (
    <>
      <div className="sp-row sp-head">
        <div className="sp-head-text">
          <div className="sp-kicker">01 / Portfolio / {kicker}</div>
          <h1 className="sp-display">Everything you ship, on one sheet</h1>
        </div>
        <p className="sp-head-aside">
          {rangeText ? `${rangeText}. ` : ''}
          {excludeInternal ? 'Internal and QA traffic excluded. ' : 'Internal traffic included. '}
          Search Console lags two days, so its numbers end on {data ? fmtDay(data.search_window.to) : '…'}.
        </p>
        <span className="sp-dot is-left" style={{ top: 30 }} />
        <span className="sp-dot is-right" style={{ top: 30 }} />
      </div>

      <form className="sp-row sp-filters" aria-label="Filters" onSubmit={(e) => e.preventDefault()}>
        <fieldset className="sp-field is-wide">
          <legend className="sp-meta">Date range</legend>
          <div className="sp-chips">
            {PERIODS.map((p) => (
              <button
                key={p.value}
                type="button"
                className="sp-chip"
                aria-pressed={period === p.value}
                onClick={() => {
                  setCustom(null);
                  setParams({ period: p.value === '30d' ? '' : p.value, from: '', to: '' });
                }}
              >
                {p.label}
              </button>
            ))}
            <button type="button" className="sp-chip" aria-pressed={period === 'custom'} aria-expanded={!!custom} onClick={openCustom}>
              Custom &gt;
            </button>
          </div>
          {custom && (
            <div className="sp-range">
              <label className="sp-meta">
                From <input type="date" value={custom.from} max={custom.to || undefined} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
              </label>
              <label className="sp-meta">
                To <input type="date" value={custom.to} min={custom.from || undefined} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
              </label>
              <button
                type="button"
                className="sp-chip"
                aria-pressed="true"
                disabled={!custom.from || !custom.to || custom.from > custom.to}
                onClick={() => {
                  setParams({ from: custom.from, to: custom.to, period: '' });
                  setCustom(null);
                }}
              >
                Apply
              </button>
            </div>
          )}
        </fieldset>
        <div className="sp-field">
          <label className="sp-meta" htmlFor="pf-compare">
            Compare with
          </label>
          <select id="pf-compare" className="sp-select" value={compare} onChange={(e) => setParams({ compare: e.target.value === 'previous' ? '' : e.target.value })}>
            {COMPARE.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <fieldset className="sp-field is-wide">
          <legend className="sp-meta">Kind</legend>
          <div className="sp-chips">
            <button type="button" className="sp-chip" aria-pressed={!params.kind} onClick={() => setParams({ kind: '' })}>
              All {data ? data.kinds.all : ''}
            </button>
            {presentKinds.map((k) => (
              <button key={k} type="button" className="sp-chip" aria-pressed={params.kind === k} onClick={() => setParams({ kind: k })}>
                {SITE_KINDS[k]} {data.kinds[k]}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="sp-field">
          <label className="sp-meta" htmlFor="pf-channel">
            Channel
          </label>
          <select id="pf-channel" className="sp-select" value={params.channel_group || ''} onChange={(e) => setParams({ channel_group: e.target.value })}>
            <option value="">All channels</option>
            {CHANNEL_NAMES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <label className="sp-meta" htmlFor="pf-device">
            Device
          </label>
          <select id="pf-device" className="sp-select" value={params.device || ''} onChange={(e) => setParams({ device: e.target.value })}>
            {DEVICES.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
          <label className="sp-meta sp-check">
            <input type="checkbox" checked={excludeInternal} onChange={(e) => setParams({ exclude_internal: e.target.checked ? '' : '0' })} />
            Exclude internal traffic
          </label>
        </div>
      </form>

      {error ? (
        <div className="sp-row sp-section">
          <h2 className="sp-h2">The sheet didn&apos;t load</h2>
          <p className="sp-muted" style={{ margin: '10px 0 16px' }}>{error}</p>
          <button type="button" className="btn btn-primary" onClick={load}>
            Try again
          </button>
        </div>
      ) : !data ? (
        <div className="sp-row sp-section">
          <div className="loading-inline">
            <div className="loading-spinner" />
          </div>
        </div>
      ) : (
        <div style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }} aria-busy={loading}>
          <div className="sp-row sp-stats">
            <div className="sp-stat">
              <span className="sp-meta">Sessions</span>
              <b>{fmt(t.sessions)}</b>
              <span className="sp-meta sp-muted">
                {t.prev_sessions == null ? `${fmt(t.visitors)} visitors` : (
                  <>
                    <span className={t.change_pct > 0 ? 'sp-up' : t.change_pct < 0 ? 'sp-down' : ''}>{fmtChange(t.change_pct)}</span> vs {fmt(t.prev_sessions)}
                  </>
                )}
              </span>
            </div>
            <div className="sp-stat">
              <span className="sp-meta">Search clicks</span>
              <b>{fmt(t.search_clicks)}</b>
              <span className="sp-meta sp-muted">
                {t.search_clicks == null ? (
                  <Link className="sp-link" href="/settings">
                    Connect Search Console &gt;&gt;&gt;
                  </Link>
                ) : (
                  `${fmt(t.search_impressions)} impressions`
                )}
              </span>
            </div>
            <div className="sp-stat">
              <span className="sp-meta">AI-assistant sessions</span>
              <b>{fmt(t.ai_sessions)}</b>
              <span className="sp-meta sp-muted">{t.ai_share_pct}% of sessions</span>
            </div>
            <div className="sp-stat">
              <span className="sp-meta">Products tracking</span>
              <b>
                {t.tracking} / {t.products}
              </b>
              <span className="sp-meta sp-muted">{t.products - t.tracking ? `${t.products - t.tracking} without visits` : 'All reporting'}</span>
            </div>
          </div>

          <div className="sp-row sp-split">
            <section style={{ flex: '999 1 560px' }} aria-labelledby="pf-trend">
              <div className="sp-section-head" style={{ marginBottom: 0 }}>
                <h2 id="pf-trend" className="sp-h2">
                  Sessions per day
                </h2>
                <TrendNote daily={data.daily} />
              </div>
              <AreaChart daily={data.daily} />
            </section>
            <section style={{ flex: '1 1 360px', display: 'flex', flexDirection: 'column', gap: 16 }} aria-labelledby="pf-ai">
              <div className="sp-kicker">02 / AI visibility</div>
              <h2 id="pf-ai" className="sp-h2">
                Who the assistants send
              </h2>
              {data.ai.by_assistant.length === 0 ? (
                <p className="sp-muted" style={{ margin: 0 }}>
                  No visits from ChatGPT, Perplexity, Gemini, Claude or the others in this range.
                </p>
              ) : (
                <>
                  <div
                    className="sp-stackbar"
                    role="img"
                    aria-label={data.ai.by_assistant.map((a) => `${a.name} ${a.sessions} sessions`).join(', ')}
                  >
                    {data.ai.by_assistant.map((a, i) => (
                      <i key={a.name} style={{ flex: `${a.sessions} 0 0`, background: ASSISTANT_COLORS[i % ASSISTANT_COLORS.length] }} />
                    ))}
                  </div>
                  <ul className="sp-legend sp-meta">
                    {data.ai.by_assistant.map((a, i) => (
                      <li key={a.name}>
                        <i style={{ background: ASSISTANT_COLORS[i % ASSISTANT_COLORS.length] }} />
                        {a.name} {a.sessions}
                      </li>
                    ))}
                  </ul>
                  <ul className="sp-list">
                    {data.ai.top.map((r) => (
                      <li key={`${r.site_id}-${r.assistant}-${r.entry_page}`}>
                        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <Link href={`/analytics/${r.site_id}?ai_assistant=${encodeURIComponent(r.assistant)}`} style={{ fontWeight: 700 }}>
                            {r.site_name}
                          </Link>{' '}
                          · {r.entry_page} <span className="sp-meta sp-muted">&nbsp;{r.assistant}</span>
                        </span>
                        <span className="sp-meta">{r.sessions}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </div>

          {data.channels.length > 0 && (
            <div className="sp-row" style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="sp-meta">Channel mix</div>
              <div className="sp-stackbar" role="img" aria-label={data.channels.map((c) => `${c.name} ${c.share_pct}%`).join(', ')}>
                {data.channels.map((c) => (
                  <i key={c.name} style={{ flex: `${c.sessions} 0 0`, background: CHANNEL_COLORS[c.name] || 'var(--chart-3)' }} />
                ))}
              </div>
              <ul className="sp-legend sp-meta">
                {data.channels.map((c) => (
                  <li key={c.name}>
                    <i style={{ background: CHANNEL_COLORS[c.name] || 'var(--chart-3)' }} />
                    <button
                      type="button"
                      className="sp-th-btn"
                      onClick={() => setParams({ channel_group: params.channel_group === c.name ? '' : c.name })}
                      aria-pressed={params.channel_group === c.name}
                      title={`Show only ${c.name}`}
                    >
                      {c.name} {c.share_pct}%
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <section className="sp-row sp-section" aria-labelledby="pf-products">
            <div className="sp-section-head">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="sp-kicker">03 / Products</div>
                <h2 id="pf-products" className="sp-display">
                  Every product, ranked
                </h2>
              </div>
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                {presentKinds.length > 1 && (
                  <label className="sp-meta" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    Kind
                    <select className="sp-input" value={params.kind || ''} onChange={(e) => setParams({ kind: e.target.value })}>
                      <option value="">All kinds ({data.kinds.all})</option>
                      {presentKinds.map((k) => (
                        <option key={k} value={k}>
                          {SITE_KINDS[k]} ({data.kinds[k]})
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="sp-meta" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  Find a product
                  <input className="sp-input" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or domain" style={{ width: 240 }} />
                </label>
                <button type="button" className="btn btn-secondary" onClick={onLive}>
                  Live now
                </button>
                <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
                  Add product
                </button>
              </div>
            </div>

            {data.products.length === 0 ? (
              <div className="empty-state">
                <h3>{data.kinds.all ? 'No products of this kind' : 'Nothing tracked yet'}</h3>
                <p>Add a website, browser extension, Cal.com link or app to start.</p>
                <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
                  Add product
                </button>
              </div>
            ) : (
              <div className="sp-table-wrap">
                <table className="sp-table" style={{ minWidth: 980 }}>
                  <thead>
                    <tr className="sp-meta">
                      <th scope="col" aria-sort={ariaSort('name')} style={{ width: '24%' }}>
                        <button type="button" className="sp-th-btn" onClick={() => toggleSort('name')}>
                          Product{sortMark('name')}
                        </button>
                      </th>
                      <th scope="col">Kind</th>
                      {[
                        ['sessions', 'Sessions'],
                        ['change_pct', 'vs prev'],
                        ['search_clicks', 'Search clicks'],
                        ['ai_sessions', 'AI sessions'],
                        ['bounce_rate', 'Bounce'],
                      ].map(([key, label]) => (
                        <th key={key} scope="col" className="is-num" aria-sort={ariaSort(key)}>
                          <button type="button" className="sp-th-btn" onClick={() => toggleSort(key)}>
                            {label}
                            {sortMark(key)}
                          </button>
                        </th>
                      ))}
                      <th scope="col" style={{ width: '22%' }}>
                        Top channels
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((p) => (
                      <ProductRow key={p.id} p={p} compare={compare} onOpen={() => router.push(`/analytics/${p.id}`)} />
                    ))}
                    {products.length === 0 && (
                      <tr>
                        <td colSpan={8} className="sp-muted">
                          No product matches “{search}”.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {adding && <AddProduct onClose={() => setAdding(false)} />}
    </>
  );
}

function ProductRow({ p, compare, onOpen }) {
  const noData = p.status === 'no_data';
  return (
    <tr className={`is-link${noData ? ' is-pending' : ''}`} onClick={onOpen}>
      <th scope="row" style={{ fontWeight: 400 }}>
        <div className="sp-product">
          <ProductIcon name={p.name} domain={p.domain} kind={p.kind} iconUrl={p.icon_url} />
          <div style={{ minWidth: 0 }}>
            <Link href={`/analytics/${p.id}`} className="sp-name" onClick={(e) => e.stopPropagation()}>
              {p.name}
            </Link>
            <div className="sp-meta sp-muted sp-product-address" style={{ fontSize: 12 }} title={p.domain}>
              {displayAddress(p.domain, p)}
            </div>
          </div>
        </div>
      </th>
      <td className="sp-meta">{p.kind_label}</td>
      <td className="sp-meta is-num" style={{ fontSize: 18 }}>
        {fmt(p.sessions)}
      </td>
      <td className={`sp-meta is-num ${p.change_pct > 0 ? 'sp-up' : p.change_pct < 0 ? 'sp-down' : ''}`}>
        {compare === 'none' || noData ? '—' : fmtChange(p.change_pct)}
      </td>
      <td className="sp-meta is-num">{fmt(p.search_clicks)}</td>
      <td className="sp-meta is-num">{p.ai_sessions || (noData ? '—' : 0)}</td>
      <td className="sp-meta is-num">{noData ? '—' : `${p.bounce_rate}%`}</td>
      <td>
        {noData && p.setup && !p.setup.complete && p.setup.next ? (
          <Link className="sp-link" href={p.setup.next.href || `/analytics/${p.id}`} onClick={(e) => e.stopPropagation()}>
            {p.setup.next.status === 'waiting' ? `Waiting: ${p.setup.next.title}` : p.setup.next.title} &gt;&gt;&gt;
          </Link>
        ) : noData ? (
          <span className="sp-meta">{statusText(p)}</span>
        ) : (
          p.top_channels.map((c) => `${c.name} ${Math.round(c.share_pct)}%`).join(' · ')
        )}
      </td>
    </tr>
  );
}

function TrendNote({ daily }) {
  if (!daily.length) return null;
  const peak = daily.reduce((a, b) => (b.sessions > a.sessions ? b : a), daily[0]);
  if (!peak.sessions) return <span className="sp-meta sp-muted">No sessions in this range</span>;
  return (
    <span className="sp-meta sp-muted">
      All products · peak {peak.sessions} on {fmtDay(peak.date)}
    </span>
  );
}

function AreaChart({ daily }) {
  if (!daily.length) return null;
  const W = 1000;
  const H = 200;
  const max = Math.max(1, ...daily.map((d) => d.sessions));
  const step = daily.length > 1 ? W / (daily.length - 1) : W;
  const pts = daily.map((d, i) => [daily.length > 1 ? i * step : W / 2, H - (d.sessions / max) * (H - 12)]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const mid = daily[Math.floor(daily.length / 2)];
  const label = `Daily sessions across all products, between ${Math.min(...daily.map((d) => d.sessions))} and ${max} a day`;
  return (
    <>
      <svg className="sp-area" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label}>
        <line x1="0" x2={W} y1={H} y2={H} stroke="var(--rule)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <line x1="0" x2={W} y1={H / 2} y2={H / 2} stroke="var(--rule-table)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <path d={`${line} L${W} ${H} L0 ${H} Z`} fill="var(--chart-1)" />
        <path d={line} fill="none" stroke="var(--chart-5)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        {daily.map((d, i) => (
          <rect key={d.date} x={Math.max(0, pts[i][0] - step / 2)} y="0" width={step} height={H} fill="transparent">
            <title>{`${fmtDay(d.date, true)}: ${d.sessions} sessions`}</title>
          </rect>
        ))}
      </svg>
      <div className="sp-axis sp-meta">
        <span>{fmtDay(daily[0].date)}</span>
        <span>{fmtDay(mid.date)}</span>
        <span>{fmtDay(daily[daily.length - 1].date)}</span>
      </div>
    </>
  );
}

function AddProduct({ onClose }) {
  const router = useRouter();
  const [kind, setKind] = useState('website');
  const [name, setName] = useState('');
  const [domain, setDomain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const hint = KIND_HINTS[kind];

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await fetch('/api/sites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, domain, kind }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not add the product');
      await invalidateSites();
      // The Overview opens with the setup checklist, snippet included.
      router.push(`/analytics/${body.site.id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="add-product-title" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="add-product-title">Add a product</h2>
          <button type="button" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <form onSubmit={submit}>
          <div className="modal-body">
            {error && <div className="auth-error">{error}</div>}
            <div className="form-group">
              <label htmlFor="ap-kind">Kind</label>
              <select id="ap-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
                {Object.entries(SITE_KINDS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="ap-name">Name</label>
              <input id="ap-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="My product" required autoFocus />
            </div>
            <div className="form-group">
              <label htmlFor="ap-domain">{hint.label}</label>
              <input id="ap-domain" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder={hint.placeholder} required />
            </div>
            {kind !== 'website' && (
              <p className="sp-muted" style={{ fontSize: 13, margin: 0 }}>
                The product gets its own sheet, which opens on a setup checklist: the snippet or store links, step by step.
              </p>
            )}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Adding…' : 'Add product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
