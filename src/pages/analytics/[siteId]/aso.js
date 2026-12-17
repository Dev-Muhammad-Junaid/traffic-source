import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import { pageTitle } from '@/lib/brand';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { useSites } from '@/hooks/useSites';

const day = (iso) => (iso ? new Date(String(iso).length <= 10 ? `${iso}T00:00:00Z` : String(iso).replace(' ', 'T') + 'Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function post(siteId, body) {
  const res = await fetch(`/api/sites/${siteId}/aso`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Something went wrong');
  return json;
}

export default function AsoPage() {
  const router = useRouter();
  const { siteId } = router.query;
  const { sites } = useSites();
  const site = sites?.find((s) => String(s.id) === String(siteId));
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    if (!siteId) return;
    const res = await fetch(`/api/sites/${siteId}/aso`);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return setError(body.error || 'Could not load ASO data');
    setError('');
    setData(body);
  }, [siteId]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (label, fn, done) => {
    setBusy(label);
    setError('');
    setNote('');
    try {
      const r = await fn();
      if (done) setNote(typeof done === 'function' ? done(r) : done);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <>
      <Head><title>{pageTitle('ASO', site?.name)}</title></Head>
      <DashboardLayout siteId={siteId} siteName={site?.name} siteDomain={site?.domain} flush>
        {(error || note) && (
          <div style={{ padding: '16px 24px 0' }}>
            {error && <div className="sp-notice is-error" role="alert">{error}</div>}
            {note && <div className="sp-notice" role="status">{note}</div>}
          </div>
        )}
        {!data && !error && <div className="loading-inline"><div className="loading-spinner" /></div>}
        {data && !data.target && (
          <Section title="Link the App Store listing first">
            <p className="sp-muted" style={{ margin: 0 }}>ASO needs the product linked to its App Store app (Settings → Store links). Extensions use their Mac App Store (Safari) version.</p>
          </Section>
        )}
        {data?.target && <Aso data={data} siteId={siteId} act={act} busy={busy} setNote={setNote} setError={setError} load={load} />}
      </DashboardLayout>
    </>
  );
}

function Section({ title, kicker, aside, actions, children }) {
  return (
    <section className="sp-section" style={{ borderTop: '1px solid var(--rule)' }}>
      <div className="sp-section-head">
        <div>
          {kicker && <div className="sp-kicker">{kicker}</div>}
          <h2 className="sp-h2">{title}</h2>
        </div>
        {actions ? <div className="sp-row-actions">{actions}</div> : aside ? <p className="sp-meta sp-muted" style={{ margin: 0, maxWidth: 440 }}>{aside}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value, note }) {
  return (
    <div className="sp-stat">
      <span className="sp-meta sp-muted">{label}</span>
      <b>{value}</b>
      {note && <span className="sp-meta sp-muted">{note}</span>}
    </div>
  );
}

function Move({ now, prev }) {
  if (prev == null && now == null) return null;
  if (prev == null) return null;
  if (now == null) return <span className="sp-meta sp-down"> out</span>;
  const d = prev - now;
  if (!d) return null;
  return <span className={`sp-meta ${d > 0 ? 'sp-up' : 'sp-down'}`}> {d > 0 ? `▲${d}` : `▼${-d}`}</span>;
}

function Aso({ data, siteId, act, busy, setNote, setError, load }) {
  const [country, setCountry] = useState(data.countries[0]);
  const [picked, setPicked] = useState(null);
  const active = data.keywords.filter((k) => k.active);
  const s = data.summary;
  const a = data.analysis;
  const platformLabel = data.target.platform === 'mac' ? 'Mac App Store' : 'App Store (iPhone)';

  return (
    <>
      <div className="sp-stats" style={{ borderBottom: '1px solid var(--rule)' }}>
        <Stat label="Keywords tracked" value={`${s.tracked} / ${data.max_keywords}`} note={platformLabel} />
        <Stat label={`In the top 12 (${s.country.toUpperCase()})`} value={s.checked ? `${s.in_top12} / ${s.tracked}` : '—'} note={s.checked ? 'Latest daily reading' : 'First reading after the daily run'} />
        <Stat label="Keyword field" value={a ? `${a.lengths.keywords} / 100` : '—'} note={a ? `Title ${a.lengths.name}/30 · subtitle ${a.lengths.subtitle}/30` : data.app_store_connected ? 'Not read yet' : 'Connect App Store Connect'} />
        <Stat label="Rank alerts" value={data.alerts.length} note="Fell 3+ places or out of the top 12 in a week" />
      </div>

      <RankSection data={data} active={active} country={country} setCountry={setCountry} picked={picked} setPicked={setPicked} siteId={siteId} act={act} busy={busy} setNote={setNote} setError={setError} load={load} />
      <AddKeywords siteId={siteId} act={act} busy={busy} count={data.keywords.length} max={data.max_keywords} />
      <ListingSection data={data} siteId={siteId} act={act} busy={busy} />
      <IdeasSection data={data} siteId={siteId} act={act} />
      <Explore data={data} siteId={siteId} act={act} />
      <Countries data={data} siteId={siteId} act={act} busy={busy} />
      <Section title="Apple Ads" kicker="Later">
        <p className="sp-muted" style={{ margin: 0 }}>
          Once you open an Apple Ads account and create an API key in it, the dashboard can add spend, cost per tap and install, and the real search terms people typed before tapping your ad. Those search terms are the best source for organic keywords.
        </p>
      </Section>
    </>
  );
}

// ───── ranks ─────

function RankSection({ data, active, country, setCountry, picked, setPicked, siteId, act, busy, setNote, setError, load }) {
  const [deep, setDeep] = useState('');

  const runDeep = async () => {
    // Apple's Search API answers browsers but not Cloudflare, so the deeper ranks are read here.
    setError('');
    setNote('');
    const entity = data.target.platform === 'mac' ? 'macSoftware' : 'software';
    const ranks = [];
    for (let i = 0; i < active.length; i++) {
      const k = active[i];
      setDeep(`Reading ${i + 1} of ${active.length}: ${k.keyword}`);
      try {
        const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(k.keyword)}&country=${country}&entity=${entity}&limit=200`);
        if (res.status === 429 || res.status === 403) {
          setError('Apple asked to slow down. The ranks read so far are saved; try the rest in a few minutes.');
          break;
        }
        const body = await res.json();
        const idx = (body.results || []).findIndex((r) => String(r.trackId) === data.target.app_id);
        ranks.push({ keyword_id: k.id, rank: idx >= 0 ? idx + 1 : null, total: body.resultCount || 0 });
      } catch {
        // One failed keyword shouldn't stop the rest.
      }
      if (i < active.length - 1) await sleep(3200);
    }
    setDeep('');
    if (ranks.length) {
      try {
        await post(siteId, { action: 'deep', country, ranks });
        setNote(`Deeper ranks read for ${ranks.length} keyword${ranks.length === 1 ? '' : 's'} in ${country.toUpperCase()}.`);
        await load();
      } catch (err) {
        setError(err.message);
      }
    }
  };

  const pickedRow = picked ? active.find((k) => k.id === picked.id) : null;
  const top = pickedRow?.ranks?.[picked.country]?.top || [];

  return (
    <Section
      kicker="Ranks"
      title="Where you rank"
      actions={
        <>
          <button type="button" className="btn btn-sm btn-secondary" disabled={!!busy || !active.length} onClick={() => act('check', () => post(siteId, { action: 'check' }), (r) => `Read ${r.checked} rank${r.checked === 1 ? '' : 's'} in ${data.countries[0].toUpperCase()}.${r.errors?.length ? ` ${r.errors.length} failed.` : ''}`)}>
            {busy === 'check' ? 'Reading…' : `Check ${data.countries[0].toUpperCase()} now`}
          </button>
          <button type="button" className="btn btn-sm btn-ghost" disabled={!!deep || !active.length} onClick={runDeep} title="Up to 200 places deep, from Apple's Search API, read in this browser">
            {deep ? 'Reading…' : `Deeper ranks (${country.toUpperCase()})`}
          </button>
        </>
      }
    >
      <p className="sp-meta sp-muted" style={{ margin: '0 0 12px' }}>
        Top 12 positions from the App Store's own search, ads skipped; read daily for {data.countries[0].toUpperCase()} and weekly for the other countries. A dash means not in the top 12. "Deep" is the position up to 200 from Apple's Search API, close to but not the same as the store.
        {deep && <><br /><b>{deep}</b></>}
      </p>
      {!active.length ? (
        <p className="sp-muted" style={{ margin: 0 }}>Add keywords below to start tracking.</p>
      ) : (
        <>
          <div className="sp-table-wrap">
            <table className="sp-table">
              <thead>
                <tr>
                  <th>Keyword</th>
                  {data.countries.map((c) => (
                    <th key={c} className="is-num">
                      <button type="button" className="sp-link" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', fontWeight: c === country ? 700 : 400 }} onClick={() => setCountry(c)} aria-pressed={c === country}>
                        {c.toUpperCase()}
                      </button>
                    </th>
                  ))}
                  <th className="is-num">Deep ({country.toUpperCase()})</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {active.map((k) => (
                  <tr key={k.id}>
                    <td>{k.keyword}</td>
                    {data.countries.map((c) => {
                      const r = k.ranks[c];
                      const sel = picked?.id === k.id && picked?.country === c;
                      return (
                        <td key={c} className="is-num">
                          {r?.date ? (
                            <button type="button" className="sp-link" style={{ background: sel ? 'var(--surface-sunk)' : 'none', border: 0, padding: '0 4px', cursor: 'pointer' }} onClick={() => setPicked(sel ? null : { id: k.id, country: c })} title={`Read ${day(r.date)}. Click for the top 12.`}>
                              {r.web_rank ?? '—'}
                            </button>
                          ) : (
                            <span className="sp-muted" title="Not read yet">·</span>
                          )}
                          {r?.date && <Move now={r.web_rank} prev={r.web_rank_prev} />}
                        </td>
                      );
                    })}
                    <td className="is-num">{k.ranks[country]?.api_date ? (k.ranks[country].api_rank ?? <span className="sp-muted" title={`Not among the ${k.ranks[country].api_total} results`}>{k.ranks[country].api_total >= 200 ? '200+' : 'none'}</span>) : <span className="sp-muted">·</span>}</td>
                    <td>
                      <button type="button" className="sp-link sp-meta" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }} onClick={() => act('remove', () => post(siteId, { action: 'remove', keyword_id: k.id }))}>
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pickedRow && <TopList title={`Top 12 for "${pickedRow.keyword}" in ${picked.country.toUpperCase()}`} results={top} appId={data.target.app_id} />}
          {data.alerts.length > 0 && (
            <ul className="sp-growth-digest" style={{ marginTop: 14 }}>
              {data.alerts.map((al, i) => (
                <li key={i} style={{ gridTemplateColumns: '74px minmax(0,1fr)' }}>
                  <span className="sp-tone is-bad">Watch</span>
                  <span>{al.text}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Section>
  );
}

function TopList({ title, results, appId }) {
  return (
    <div style={{ marginTop: 16 }}>
      <h3 className="sp-meta" style={{ margin: '0 0 8px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{title}</h3>
      {!results.length ? (
        <p className="sp-muted" style={{ margin: 0 }}>No results.</p>
      ) : (
        <ol style={{ margin: 0, paddingLeft: 22, display: 'grid', gap: 4 }}>
          {results.map((r) => (
            <li key={r.id} style={{ fontWeight: r.id === appId ? 700 : 400 }}>
              <a className="sp-link" href={`https://apps.apple.com/app/id${r.id}`} target="_blank" rel="noreferrer">{r.name}</a>
              {r.subtitle && <span className="sp-muted"> · {r.subtitle}</span>}
              {r.rating ? <span className="sp-meta sp-muted"> · ★ {r.rating}{r.rating_count ? ` (${r.rating_count})` : ''}</span> : null}
              {r.id === appId && <span className="sp-meta"> · you</span>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function AddKeywords({ siteId, act, busy, count, max }) {
  const [text, setText] = useState('');
  return (
    <Section kicker="Keywords" title="Track keywords" aside={`${count} of ${max}. One per line or comma separated. Use what people type in the App Store search, 1 to 3 words each.`}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          act('add', () => post(siteId, { action: 'add', keywords: text }), (r) => {
            setText('');
            return `Added ${r.added} keyword${r.added === 1 ? '' : 's'}${r.skipped ? `, ${r.skipped} already tracked or over the limit` : ''}. Ranks are read in the next daily run, or press Check now.`;
          });
        }}
        style={{ display: 'grid', gap: 8, maxWidth: 640 }}
      >
        <textarea className="sp-input" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={'passport expiry\nvisa reminder\ndocument expiry tracker'} aria-label="Keywords to track" />
        <div>
          <button type="submit" className="btn btn-sm btn-primary" disabled={!text.trim() || !!busy}>{busy === 'add' ? 'Adding…' : 'Add keywords'}</button>
        </div>
      </form>
    </Section>
  );
}

// ───── listing ─────

function ListingSection({ data, siteId, act, busy }) {
  // The listing may be read after the page opened, so fall back to the main locale each render.
  const [locale, setLocale] = useState(null);
  const l = data.listing.find((x) => x.locale === (locale || data.primary_locale)) || data.listing[0];
  const a = data.analysis;
  return (
    <Section
      kicker="Listing"
      title="Title, subtitle and keyword field"
      actions={
        <button type="button" className="btn btn-sm btn-secondary" disabled={!!busy || !data.app_store_connected} onClick={() => act('listing', () => post(siteId, { action: 'listing' }), (r) => `Read ${r.locales} language${r.locales === 1 ? '' : 's'} from App Store Connect.`)}>
          {busy === 'listing' ? 'Reading…' : 'Read from App Store Connect'}
        </button>
      }
    >
      {!data.app_store_connected && <p className="sp-muted" style={{ margin: '0 0 10px' }}>Connect App Store Connect in Integrations to read the private keyword field.</p>}
      {data.listing_error && <div className="sp-notice is-error" style={{ marginBottom: 10 }}>{data.listing_error}</div>}
      {!l ? (
        <p className="sp-muted" style={{ margin: 0 }}>Not read yet. It is read weekly, or press the button.</p>
      ) : (
        <>
          {data.listing.length > 1 && (
            <div className="sp-chips" style={{ marginBottom: 10 }}>
              {data.listing.map((x) => (
                <button key={x.locale} type="button" className="sp-chip" aria-pressed={x.locale === l.locale} onClick={() => setLocale(x.locale)}>{x.locale}</button>
              ))}
            </div>
          )}
          <dl style={{ display: 'grid', gridTemplateColumns: '140px minmax(0,1fr)', gap: '6px 14px', margin: 0 }}>
            <dt className="sp-meta sp-muted">Title</dt>
            <dd style={{ margin: 0 }}>{l.name || '—'} <span className="sp-meta sp-muted">{(l.name || '').length}/30</span></dd>
            <dt className="sp-meta sp-muted">Subtitle</dt>
            <dd style={{ margin: 0 }}>{l.subtitle || '—'} <span className="sp-meta sp-muted">{(l.subtitle || '').length}/30</span></dd>
            <dt className="sp-meta sp-muted">Keyword field</dt>
            <dd style={{ margin: 0, wordBreak: 'break-word' }}>{l.keywords || '—'} <span className="sp-meta sp-muted">{(l.keywords || '').length}/100</span></dd>
            <dt className="sp-meta sp-muted">Version</dt>
            <dd style={{ margin: 0 }}>{l.version || '—'} <span className="sp-meta sp-muted">{l.state ? l.state.replace(/_/g, ' ').toLowerCase() : ''} · read {day(l.fetched_at)}</span></dd>
          </dl>
          {a && l.locale === data.primary_locale && (
            <>
              {a.issues.length > 0 && (
                <ul className="sp-growth-digest" style={{ marginTop: 14 }}>
                  {a.issues.map((i, n) => (
                    <li key={n} style={{ gridTemplateColumns: '74px minmax(0,1fr)' }}>
                      <span className={`sp-tone is-${['spaces', 'repeat', 'twice', 'empty'].includes(i.kind) ? 'fail' : 'warn'}`}>{['spaces', 'repeat', 'twice', 'empty'].includes(i.kind) ? 'Fix' : 'Improve'}</span>
                      <span>{i.text}</span>
                    </li>
                  ))}
                </ul>
              )}
              {a.coverage.length > 0 && (
                <div className="sp-table-wrap" style={{ marginTop: 14 }}>
                  <table className="sp-table">
                    <thead>
                      <tr><th>Tracked keyword</th><th>In your listing</th><th>Missing words</th></tr>
                    </thead>
                    <tbody>
                      {a.coverage.map((c) => (
                        <tr key={c.keyword}>
                          <td>{c.keyword}</td>
                          <td>{c.covered ? <span className="sp-tone is-good">{c.in_name ? 'Yes, in the title' : 'Yes'}</span> : <span className="sp-tone is-bad">No</span>}</td>
                          <td>{c.missing.join(', ') || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="sp-meta sp-muted" style={{ margin: '6px 0 0' }}>The App Store matches each word across the title, subtitle and keyword field, so a keyword ranks only when all its words are in one of them. Words in the title count most.</p>
                </div>
              )}
            </>
          )}
        </>
      )}
    </Section>
  );
}

function IdeasSection({ data, siteId, act }) {
  return (
    <Section kicker="Ideas" title="Keyword ideas from the apps that rank" aside="Words and pairs that two or more of the apps ranking for your keywords use in their names and subtitles. Click one to track it.">
      {!data.ideas.length ? (
        <p className="sp-muted" style={{ margin: 0 }}>Ideas appear after the first ranks are read.</p>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {data.ideas.map((i) => (
            <button
              key={i.term}
              type="button"
              className="sp-chip"
              title={`Used by ${i.apps} apps, e.g. ${i.examples.join(', ')}${i.in_listing ? '. Already in your listing.' : ''}`}
              onClick={() => act('add', () => post(siteId, { action: 'add', keywords: i.term }), `Tracking "${i.term}".`)}
            >
              {i.term} <span className="sp-muted">· {i.apps}{i.in_listing ? ' ✓' : ''}</span>
            </button>
          ))}
        </div>
      )}
    </Section>
  );
}

function Explore({ data, siteId, act }) {
  const [keyword, setKeyword] = useState('');
  const [country, setCountry] = useState(data.countries[0]);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const countries = useMemo(() => data.countries, [data.countries]);
  return (
    <Section kicker="Research" title="Look up any search" aside="The live top 12 for a search in any storefront, and what people type after it in the App Store search box. A term that shows up as a suggestion gets real searches.">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setErr('');
          setLoading(true);
          try {
            setResult(await post(siteId, { action: 'explore', keyword, country }));
          } catch (x) {
            setErr(x.message);
          } finally {
            setLoading(false);
          }
        }}
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}
      >
        <input className="sp-input" style={{ minWidth: 260 }} value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="passport renewal reminder" aria-label="Search term" />
        <select className="sp-select" value={country} onChange={(e) => setCountry(e.target.value)} aria-label="Country">
          {countries.map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}
        </select>
        <button type="submit" className="btn btn-sm btn-secondary" disabled={!keyword.trim() || loading}>{loading ? 'Searching…' : 'Search'}</button>
      </form>
      {err && <div className="sp-notice is-error" style={{ marginTop: 10 }}>{err}</div>}
      {result && (
        <>
          <p style={{ margin: '12px 0 0' }}>{result.rank ? <>You rank <b>#{result.rank}</b> for "{result.keyword}" in {result.country.toUpperCase()}.</> : <>You're not in the top 12 for "{result.keyword}" in {result.country.toUpperCase()}.</>}</p>
          {result.suggestions?.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <h3 className="sp-meta" style={{ margin: '0 0 8px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>What people type (App Store autocomplete, most popular first)</h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {result.suggestions.map((t) => (
                  <button key={t} type="button" className="sp-chip" title="Track this keyword" onClick={() => act('add', () => post(siteId, { action: 'add', keywords: t }), `Tracking "${t}".`)}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}
          <TopList title="Top 12" results={result.results} appId={data.target.app_id} />
        </>
      )}
    </Section>
  );
}

function Countries({ data, siteId, act, busy }) {
  const [text, setText] = useState(data.countries.join(', '));
  return (
    <Section kicker="Storefronts" title="Countries" aside="Up to 10 two-letter codes. The first is read daily, the others once a week. Started from your top download countries, then the biggest markets.">
      <form onSubmit={(e) => { e.preventDefault(); act('countries', () => post(siteId, { action: 'countries', countries: text }), 'Countries saved.'); }} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input className="sp-input" style={{ minWidth: 360 }} value={text} onChange={(e) => setText(e.target.value)} aria-label="Countries" />
        <button type="submit" className="btn btn-sm btn-secondary" disabled={!!busy}>Save</button>
      </form>
    </Section>
  );
}
