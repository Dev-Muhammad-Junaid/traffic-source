import { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { pageTitle } from '@/lib/brand';

const day = (iso) =>
  iso
    ? new Date(String(iso).length <= 10 ? `${iso}T00:00:00Z` : String(iso).replace(' ', 'T') + (/[Z+]/.test(String(iso).slice(10)) ? '' : 'Z')).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—';
const signedPct = (n) => (n == null ? '—' : `${n > 0 ? '+' : ''}${n}%`);

const STAGE = { rolling: 'Rolling out', settling: 'Settling', ready: 'Ready to review' };
const VERDICT = { hit: ['bad', 'Lost traffic'], gain: ['good', 'Gained'], mixed: ['warn', 'Mixed'], steady: ['info', 'No change'] };
const SECTION = { aso: 'App Store', search: 'Search', index: 'Index', checks: 'Site checks', ai: 'AI answers', links: 'Links', jobs: 'Background job', sources: 'Data source', growth: 'Growth' };

async function send(body) {
  const res = await fetch('/api/checkup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Could not save');
  return json;
}

export default function CheckupPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (refresh = false) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/checkup${refresh ? '?refresh=1' : ''}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not load the checkup');
      setData(body);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const review = async (body) => {
    setError('');
    try {
      setData(await send(body));
    } catch (err) {
      setError(err.message);
    }
  };

  const c = data?.counts;
  return (
    <>
      <Head>
        <title>{pageTitle('Checkup')}</title>
      </Head>
      <DashboardLayout bare>
        <div className="sp-row sp-head">
          <div className="sp-head-text">
            <div className="sp-kicker">02 / Checkup</div>
            <h1 className="sp-display">What to review this week</h1>
          </div>
          <p className="sp-head-aside">
            Google updates to follow up, problems across your products, what is still not set up, and a short routine.
            {data ? ` Read ${day(data.built_at)}.` : ''}{' '}
            <button type="button" className="sp-link" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }} onClick={() => load(true)} disabled={busy}>
              {busy && data ? 'Refreshing…' : 'Refresh now'}
            </button>
          </p>
        </div>

        {error && (
          <div className="sp-row" style={{ padding: '16px 24px 0' }}>
            <div className="sp-notice is-error" role="alert">{error}</div>
          </div>
        )}
        {!data && !error && (
          <div className="sp-row sp-section">
            <div className="loading-inline"><div className="loading-spinner" /></div>
          </div>
        )}

        {data && (
          <div style={{ opacity: busy ? 0.6 : 1, transition: 'opacity .15s' }} aria-busy={busy}>
            <div className="sp-row sp-stats">
              <Count label="Updates to review" value={c.updates_to_review} />
              <Count label="Needs attention" value={c.attention} />
              <Count label="Setup gaps" value={c.setup} />
              <Count label="Routine left" value={c.routine_left} note="This week and month" />
            </div>
            <Updates updates={data.updates} review={review} />
            <Attention items={data.attention} snoozed={data.snoozed} review={review} />
            <Setup products={data.setup} gaps={data.portfolio_gaps} review={review} />
            <Routine items={data.routine} jobs={data.jobs} review={review} />
          </div>
        )}
      </DashboardLayout>
    </>
  );
}

function Count({ label, value, note }) {
  return (
    <div className="sp-stat">
      <span className="sp-meta sp-muted">{label}</span>
      <b>{value}</b>
      {note && <span className="sp-meta sp-muted">{note}</span>}
    </div>
  );
}

function Section({ id, title, kicker, aside, children }) {
  return (
    <section className="sp-row sp-section" aria-labelledby={id}>
      <div className="sp-section-head">
        <div>
          {kicker && <div className="sp-kicker">{kicker}</div>}
          <h2 className="sp-h2" id={id}>{title}</h2>
        </div>
        {aside && <p className="sp-meta sp-muted" style={{ margin: 0, maxWidth: 420 }}>{aside}</p>}
      </div>
      {children}
    </section>
  );
}

function Tone({ tone, children }) {
  return <span className={`sp-tone is-${tone}`}>{children}</span>;
}

const linkBtn = { background: 'none', border: 0, padding: 0, cursor: 'pointer' };

// ───── Google updates ─────

function Updates({ updates, review }) {
  return (
    <Section
      id="ck-updates"
      kicker="Google"
      title="Ranking updates to follow up"
      aside="Each update is judged on the 14 days after it ends against the 14 days before it began, so the review date is about 17 days after it ends."
    >
      {!updates.length ? (
        <p className="sp-muted" style={{ margin: 0 }}>No Google ranking updates in the last 120 days.</p>
      ) : (
        <div style={{ display: 'grid', gap: 18 }}>
          {updates.map((u) => (
            <UpdateRow key={u.key} u={u} review={review} />
          ))}
        </div>
      )}
    </Section>
  );
}

function UpdateRow({ u, review }) {
  const [note, setNote] = useState(u.review?.note || '');
  const [open, setOpen] = useState(false);
  const verdict = VERDICT[u.verdict];
  const decided = u.review?.status === 'done';
  return (
    <article style={{ borderTop: '1px solid var(--rule-soft)', paddingTop: 14 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'baseline', justifyContent: 'space-between' }}>
        <div>
          <b>{u.url ? <a className="sp-link" href={u.url} target="_blank" rel="noreferrer">{u.title}</a> : u.title}</b>{' '}
          <span className="sp-meta sp-muted">
            · {STAGE[u.stage]} · began {day(u.began)}
            {u.ended ? `, ended ${day(u.ended)}` : ''}
            {u.review_on && !decided ? ` · review on ${day(u.review_on)}` : ''}
          </span>
        </div>
        <div className="sp-meta">
          {decided ? <Tone tone="good">Decided {day(u.review.reviewed_at)}</Tone> : verdict ? <Tone tone={verdict[0]}>{verdict[1]}</Tone> : null}
        </div>
      </div>
      <p style={{ margin: '6px 0 10px' }}>{u.advice}</p>
      {u.stage !== 'ready' && u.products.length > 0 && (
        <p className="sp-meta sp-muted" style={{ margin: 0 }}>Products to watch: {u.products.map((p) => p.name).join(', ')}</p>
      )}
      {u.stage === 'ready' && u.products.length > 0 && (
        <div className="sp-table-wrap">
          <table className="sp-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Result</th>
                <th className="is-num">Clicks a day</th>
                <th className="is-num">Impressions a day</th>
                <th className="is-num">Avg. position</th>
              </tr>
            </thead>
            <tbody>
              {u.products.map((p) => {
                const v = VERDICT[p.verdict];
                return (
                  <tr key={p.id}>
                    <td><Link className="sp-link" href={`/analytics/${p.id}/growth?view=search`}>{p.name}</Link></td>
                    <td>{v ? <Tone tone={v[0]}>{v[1]}</Tone> : <span className="sp-muted">{u.stage === 'ready' ? 'Too little data' : 'Waiting'}</span>}</td>
                    <td className="is-num">
                      {signedPct(p.clicks_pct)}
                      {p.clicks_per_day != null && p.clicks_per_day < 2 ? '*' : ''}
                    </td>
                    <td className="is-num">{signedPct(p.impressions_pct)}</td>
                    <td className="is-num">{p.position_change == null ? '—' : p.position_change === 0 ? 'No change' : p.position_change < 0 ? `Up ${Math.abs(p.position_change)}` : `Down ${p.position_change}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {u.products.some((p) => p.clicks_per_day != null && p.clicks_per_day < 2) && (
            <p className="sp-meta sp-muted" style={{ margin: '6px 0 0' }}>* Fewer than 2 clicks a day before the update, so the clicks change is noise and is not used in the result.</p>
          )}
        </div>
      )}
      {decided && u.review.note && (
        <p style={{ margin: '10px 0 0', fontSize: 14 }}>
          <b>Decision:</b> {u.review.note}
        </p>
      )}
      <div style={{ marginTop: 10 }}>
        {u.stage === 'ready' && !decided && !open && (
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => setOpen(true)}>
            Record a decision
          </button>
        )}
        {decided && !open && (
          <button type="button" className="sp-link sp-meta" style={linkBtn} onClick={() => setOpen(true)}>
            Edit decision
          </button>
        )}
        {open && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              review({ key: u.key, status: 'done', note });
              setOpen(false);
            }}
            style={{ display: 'grid', gap: 8, maxWidth: 640 }}
          >
            <label className="sp-meta" htmlFor={`note-${u.id}`}>What you decided (for example: no action, or refresh the pricing page)</label>
            <textarea id={`note-${u.id}`} className="sp-input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="btn btn-sm btn-primary">Save decision</button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
              {decided && (
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => { review({ key: u.key, status: 'open' }); setOpen(false); }}>
                  Reopen
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </article>
  );
}

// ───── needs attention ─────

function Attention({ items, snoozed, review }) {
  return (
    <Section
      id="ck-attention"
      kicker="Problems"
      title="Needs attention"
      aside={`Bad news from every product's Growth tab, failing data sources and background jobs that stopped. Done hides an item for 30 days; if it is still true then, it comes back.${snoozed ? ` ${snoozed} hidden for now.` : ''}`}
    >
      {!items.length ? (
        <p className="sp-muted" style={{ margin: 0 }}>Nothing needs attention right now.</p>
      ) : (
        <ul className="sp-growth-digest">
          {items.map((a) => (
            <li key={a.key} style={{ gridTemplateColumns: '150px minmax(0, 1fr) auto' }}>
              <span className="sp-meta">
                <b>{a.product}</b>
                <br />
                <span className="sp-muted">{SECTION[a.section] || a.section}</span>
              </span>
              <span>{a.text}</span>
              <span className="sp-meta" style={{ display: 'flex', gap: 12, whiteSpace: 'nowrap' }}>
                <Link className="sp-link" href={a.href}>Open</Link>
                <button type="button" className="sp-link" style={linkBtn} onClick={() => review({ key: a.key, status: 'snoozed', days: 7 })}>Snooze 7 days</button>
                <button type="button" className="sp-link" style={linkBtn} onClick={() => review({ key: a.key, status: 'done' })}>Done</button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

// ───── setup gaps ─────

function Setup({ products, gaps, review }) {
  return (
    <Section
      id="ck-setup"
      kicker="Coverage"
      title="Not set up yet"
      aside="What each product still needs for full SEO, AI-answer and listing coverage. Skip an item that does not apply."
    >
      {!products.length && !gaps.length ? (
        <p className="sp-muted" style={{ margin: 0 }}>Every product is fully set up.</p>
      ) : (
        <div style={{ display: 'grid', gap: 14 }}>
          {gaps.length > 0 && <SetupGroup title="All products" items={gaps} review={review} />}
          {products.map((p) => (
            <SetupGroup key={p.product_id} title={p.product} href={`/analytics/${p.product_id}/growth?view=setup`} items={p.items} review={review} />
          ))}
        </div>
      )}
    </Section>
  );
}

function SetupGroup({ title, href, items, review }) {
  return (
    <div style={{ borderTop: '1px solid var(--rule-soft)', paddingTop: 10 }}>
      <b>{href ? <Link className="sp-link" href={href}>{title}</Link> : title}</b>
      <ul style={{ listStyle: 'none', margin: '6px 0 0', padding: 0, display: 'grid', gap: 6 }}>
        {items.map((i) => (
          <li key={i.key} style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'baseline' }}>
            <Link className="sp-link" href={i.href}>{i.label}</Link>
            {i.detail && <span className="sp-meta sp-muted">{i.detail}</span>}
            <button type="button" className="sp-link sp-meta" style={{ ...linkBtn, marginLeft: 'auto' }} onClick={() => review({ key: i.key, status: 'done' })}>
              Skip
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ───── routine ─────

function Routine({ items, jobs, review }) {
  return (
    <Section id="ck-routine" kicker="Routine" title="Weekly and monthly checkup" aside="Tick each one off when it's done. Weekly items reset on Monday, monthly ones on the 1st.">
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
        {items.map((r) => (
          <li key={r.key}>
            <label className="sp-check" style={{ display: 'flex', gap: 10, alignItems: 'baseline' }}>
              <input type="checkbox" checked={r.done} onChange={(e) => review({ key: r.key, status: e.target.checked ? 'done' : 'open' })} />
              <span>
                {r.label} <span className="sp-meta sp-muted">· {r.every === 'week' ? 'weekly' : 'monthly'}{r.done ? ` · done ${day(r.reviewed_at)}` : ''}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>

      <h3 className="sp-meta" style={{ margin: '22px 0 8px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Runs by itself</h3>
      <div className="sp-table-wrap">
        <table className="sp-table">
          <thead>
            <tr>
              <th>Job</th>
              <th>How often</th>
              <th>Last run (oldest product)</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j.key}>
                <td>{j.label}</td>
                <td>{j.cadence}</td>
                <td>{j.last_at ? day(j.last_at) : 'Never'}</td>
                <td>{j.note ? <span className="sp-muted">{j.note}</span> : j.late ? <Tone tone="bad">Late</Tone> : <Tone tone="good">On time</Tone>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
