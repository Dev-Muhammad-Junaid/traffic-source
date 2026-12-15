import { useEffect, useState } from 'react';
import Link from 'next/link';
import SettingsSection from './SettingsSection';

const day = (iso) => (iso ? new Date(String(iso).replace(' ', 'T') + (String(iso).includes('Z') ? '' : 'Z')).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : null);

function Cell({ source, href }) {
  if (!source) return <span className="sp-muted" title="Does not apply to this kind of product">—</span>;
  if (!source.linked) {
    return (
      <Link className="sp-link" href={href}>
        <span className="sp-status-wait">Not linked</span>
      </Link>
    );
  }
  const problem = source.error || source.status === 'error';
  return (
    <span style={{ display: 'grid', gap: 2 }} title={source.error || undefined}>
      <span className={problem ? 'sp-status-bad' : 'sp-status-ok'} style={{ whiteSpace: 'normal' }}>{source.label}</span>
      {problem ? <span className="sp-meta sp-down">Sync error</span> : source.last_sync_at ? <span className="sp-meta sp-muted">Synced {day(source.last_sync_at)}</span> : null}
    </span>
  );
}

function Tracker({ t, id }) {
  if (!t) return <span className="sp-muted" title="Does not apply to this kind of product">—</span>;
  if (!t.linked) return <Link className="sp-link" href={`/analytics/${id}/settings#tracking`}><span className="sp-status-wait">No visits in 30 days</span></Link>;
  return <span className="sp-status-ok">{t.views_30d.toLocaleString('en-US')} views · 30 days</span>;
}

/** Every product against every data source, and what each account has that no product uses. */
export default function ConnectionsOverview() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/settings/connections')
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(body.error || 'Could not load connections');
        setData(body);
      })
      .catch((err) => setError(err.message));
  }, []);

  if (error) return <div className="sp-notice is-error" style={{ margin: 24 }}>{error}</div>;
  if (!data) return <div className="loading-inline"><div className="loading-spinner" /></div>;

  const u = data.unlinked;
  const accounts = [
    ['Search Console', data.accounts.gsc],
    ['Google Analytics', data.accounts.ga4],
    ['Bing Webmaster', data.accounts.bing],
  ];

  return (
    <>
      <section className="sp-section" style={{ borderBottom: '1px solid var(--rule)' }}>
        <div className="sp-section-head">
          <div>
            <div className="sp-kicker">01 / Map</div>
            <h2 className="sp-h2">What each product is linked to</h2>
          </div>
          <p className="sp-meta sp-muted" style={{ maxWidth: 420, margin: 0 }}>A dash means the source does not apply to that kind of product. Click Not linked to link it.</p>
        </div>
        <div className="sp-table-wrap">
          <table className="sp-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Tracker</th>
                <th>Search Console</th>
                <th>Google Analytics</th>
                <th>Bing</th>
                <th>Stores / Cal.com</th>
              </tr>
            </thead>
            <tbody>
              {data.products.map((p) => (
                <tr key={p.id}>
                  <th scope="row" style={{ fontWeight: 400 }}>
                    <Link className="sp-name" href={`/analytics/${p.id}`}>{p.name}</Link>
                    <div className="sp-meta sp-muted">{p.kind_label}</div>
                  </th>
                  <td><Tracker t={p.tracker} id={p.id} /></td>
                  <td><Cell source={p.gsc} href={`/analytics/${p.id}/gsc`} /></td>
                  <td><Cell source={p.ga4} href={`/analytics/${p.id}/ga4`} /></td>
                  <td><Cell source={p.bing} href={`/analytics/${p.id}/bing`} /></td>
                  <td>
                    {p.stores.length === 0 && !p.cal && <span className="sp-muted">—</span>}
                    <div style={{ display: 'grid', gap: 6 }}>
                      {p.stores.map((s) => (
                        <div key={s.store}>
                          <div className="sp-meta sp-muted">{s.store_label}</div>
                          <Cell source={s} href={`/analytics/${p.id}/settings`} />
                        </div>
                      ))}
                      {p.cal && <Cell source={p.cal} href={`/analytics/${p.id}/settings`} />}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data.missing.length > 0 ? (
          <p className="sp-meta" style={{ marginTop: 14 }}>
            Not linked yet: {data.missing.map((m, i) => (
              <span key={`${m.product_id}-${m.source}`}>{i ? ' · ' : ''}<Link className="sp-link" href={m.href}>{m.product} → {m.source}</Link></span>
            ))}
          </p>
        ) : (
          <p className="sp-meta sp-muted" style={{ marginTop: 14 }}>Every product is linked to every source that applies to it.</p>
        )}
      </section>

      <SettingsSection
        number="02 / Accounts"
        title="Accounts and unused properties"
        description="The account behind each connection, and properties it can see that no product uses. An unused property is usually a product not added yet, or one linked to the wrong property."
      >
        <ul className="sp-list" style={{ marginBottom: 20 }}>
          {accounts.map(([name, who]) => (
            <li key={name}>
              <span>{name}</span>
              <span className={who ? 'sp-status-ok' : 'sp-status-wait'}>{who || 'Not connected'}</span>
            </li>
          ))}
        </ul>
        {Object.entries(data.errors || {}).map(([k, v]) => (
          <div key={k} className="sp-notice is-error" style={{ marginBottom: 10 }}>{k.toUpperCase()}: {v}</div>
        ))}
        <div style={{ display: 'grid', gap: 18 }}>
          <div>
            <div className="sp-kicker">Search Console properties without a product</div>
            {u.gsc.length ? <p style={{ margin: '6px 0 0' }}>{u.gsc.join(' · ')}</p> : <p className="sp-muted" style={{ margin: '6px 0 0' }}>None.</p>}
          </div>
          <div>
            <div className="sp-kicker">Google Analytics properties without a product</div>
            {u.ga4.length ? (
              <table className="sp-table" style={{ marginTop: 6 }}>
                <thead><tr><th>Property</th><th>Account</th><th className="is-num">ID</th></tr></thead>
                <tbody>
                  {u.ga4.map((p) => (
                    <tr key={p.id}><td>{p.name}</td><td className="sp-muted">{p.account}</td><td className="is-num sp-muted">{p.id}</td></tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="sp-muted" style={{ margin: '6px 0 0' }}>None.</p>
            )}
          </div>
          <div>
            <div className="sp-kicker">Bing sites without a product</div>
            {u.bing.length ? <p style={{ margin: '6px 0 0' }}>{u.bing.join(' · ')}</p> : <p className="sp-muted" style={{ margin: '6px 0 0' }}>None.</p>}
          </div>
        </div>
      </SettingsSection>
    </>
  );
}
