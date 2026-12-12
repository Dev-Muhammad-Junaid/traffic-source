import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import Link from 'next/link';
import { pageTitle } from '@/lib/brand';
import DashboardLayout from '@/components/layout/DashboardLayout';
import MetricStrip from '@/components/ui/MetricStrip';
import TimeSeriesChart from '@/components/charts/TimeSeriesChart';
import CountryFlag from '@/components/ui/CountryFlag';
import { getCountryName } from '@/lib/formatters';
import { useDateRange } from '@/contexts/DateRangeContext';
import { useSites } from '@/hooks/useSites';
import { usersSeries } from '@/lib/store-series';

function money(amount, currency, digits = 2) {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: digits }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

const stars = (n) => (n == null ? '' : '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n)));
const pct = (v) => (v == null ? '—' : `${Math.round(v * 10000) / 100}%`);

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function Panel({ title, children }) {
  return (
    <div className="panel" style={{ marginBottom: 20 }}>
      <div className="panel-header"><div className="panel-tabs"><span className="panel-tab active">{title}</span></div></div>
      <div className="panel-body" style={{ padding: 0 }}>{children}</div>
    </div>
  );
}

export default function StorePage() {
  const router = useRouter();
  const { siteId } = router.query;
  const { period, customRange } = useDateRange();
  const { sites } = useSites();
  const site = sites?.find((s) => String(s.id) === String(siteId));
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!siteId) return;
    const qs = new URLSearchParams(customRange || { period }).toString();
    const res = await fetch(`/api/analytics/${siteId}/store?${qs}`);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return setError(body.error || 'Could not load store data');
    setError('');
    setData(body);
  }, [siteId, period, customRange]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <>
      <Head><title>{pageTitle('Store', site?.name)}</title></Head>
      <DashboardLayout siteId={siteId} siteName={site?.name} siteDomain={site?.domain}>
        {error && <div className="sp-notice is-error" role="alert">{error}</div>}
        {!data && !error && <div className="loading-inline"><div className="loading-spinner" /></div>}
        {data && <StoreReport data={data} siteId={siteId} />}
      </DashboardLayout>
    </>
  );
}

const STORE_NAMES = { app_store: 'Mac App Store (Safari)', google_play: 'Google Play', chrome_web_store: 'Chrome Web Store' };

const signed = (n) => (n == null ? '' : n > 0 ? `+${n.toLocaleString('en-US')}` : n.toLocaleString('en-US'));

function ExtensionReport({ data, siteId }) {
  const t = data.totals;
  const chrome = data.stores.find((s) => s.store === 'chrome_web_store');
  const mac = data.stores.find((s) => s.store === 'app_store');
  const users = usersSeries(data.daily, data.range);

  if (!data.stores.length) {
    return (
      <div className="panel" style={{ padding: 48, textAlign: 'center' }}>
        <h2 className="sp-h2" style={{ margin: '0 0 8px' }}>No store listing yet</h2>
        <p style={{ margin: '0 0 24px', color: 'var(--text-muted)' }}>
          Add the extension’s Chrome Web Store listing, its Mac App Store (Safari) listing, or both, in settings.
        </p>
        <Link href={`/analytics/${siteId}/settings`} className="btn btn-primary">Open settings</Link>
      </div>
    );
  }

  const metrics = [
    { label: data.stores.length > 1 ? 'Users, all stores' : 'Users', value: t.activeDevices?.value ?? null },
    { label: 'User growth', value: t.activeDevices?.change != null ? signed(t.activeDevices.change) : '—' },
    { label: 'Rating', value: t.rating?.average ?? null },
    { label: 'Ratings', value: t.rating?.count ?? null },
  ];
  if (mac) {
    // Until App Store Connect has synced once, there are no Mac numbers, not zero.
    const synced = Boolean(mac.link.lastSyncAt);
    metrics.push({ label: 'Mac downloads', value: synced ? mac.totals.installs : '—', change: synced ? t.changes.installs ?? undefined : undefined });
    metrics.push({
      label: 'Proceeds',
      value: !synced ? '—' : t.proceeds[0] ? money(t.proceeds[0].amount, t.proceeds[0].currency, 0) : money(0, 'USD', 0),
    });
  }

  const notes = data.stores.filter((s) => s.link.lastError);

  return (
    <>
      <MetricStrip metrics={metrics} />
      {notes.map((s) => (
        <div key={s.store} className={`sp-notice${s.link.status === 'error' ? ' is-error' : ''}`} role="status" style={{ margin: '16px 0' }}>
          {STORE_NAMES[s.store]}: {s.link.lastError}
        </div>
      ))}

      <div className="panel" style={{ margin: '20px 0' }}>
        <div className="chart-panel-header">
          <span className="chart-panel-hint">
            {chrome ? 'Users per day' : 'Users'}
            {mac && chrome ? '. Chrome reports users; the Mac App Store reports downloads, below.' : ''}
          </span>
        </div>
        <TimeSeriesChart data={users.data} dataKey="users" range={users.range} emptyText="No user counts yet. The first one arrives with the next daily sync." />
      </div>

      <Panel title="By store">
        <table className="journey-table">
          <thead>
            <tr>
              <th>Store</th>
              <th style={{ textAlign: 'right' }}>Users</th>
              <th style={{ textAlign: 'right' }}>Growth</th>
              <th style={{ textAlign: 'right' }}>Downloads</th>
              <th style={{ textAlign: 'right' }}>Rating</th>
            </tr>
          </thead>
          <tbody>
            {data.stores.map((s) => (
              <tr key={s.store}>
                <td>
                  <div>{STORE_NAMES[s.store] || s.store}</div>
                  <div className="sp-muted" style={{ fontSize: 12 }}>
                    {[s.link.appName, s.link.lastSyncAt ? `synced ${fmtDate(`${s.link.lastSyncAt.replace(' ', 'T')}Z`)}` : 'not synced yet'].filter(Boolean).join(' · ')}
                  </div>
                </td>
                <td style={{ textAlign: 'right' }}>{s.activeDevices ? s.activeDevices.value.toLocaleString('en-US') : '—'}</td>
                <td style={{ textAlign: 'right' }}>{s.activeDevices?.change != null ? signed(s.activeDevices.change) : '—'}</td>
                <td style={{ textAlign: 'right' }}>{s.store === 'app_store' && s.link.lastSyncAt ? s.totals.installs.toLocaleString('en-US') : '—'}</td>
                <td style={{ textAlign: 'right' }}>{s.rating ? `${s.rating.average} (${(s.rating.count || 0).toLocaleString('en-US')})` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      {mac && data.countries.length > 0 && (
        <Panel title="Mac downloads by country">
          <table className="journey-table">
            <thead><tr><th>Country</th><th style={{ textAlign: 'right' }}>Downloads</th></tr></thead>
            <tbody>
              {data.countries.map((c) => (
                <tr key={c.country}>
                  <td><span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><CountryFlag code={c.country} size="s" />{getCountryName(c.country) || c.country}</span></td>
                  <td style={{ textAlign: 'right' }}>{Number(c.installs).toLocaleString('en-US')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      {data.reviews.recent.length > 0 && <Reviews reviews={data.reviews} />}
    </>
  );
}

function Reviews({ reviews }) {
  return (
    <Panel title={`Reviews${reviews.period.count ? ` · ${reviews.period.count} in period, average ${reviews.period.average}` : ''}`}>
      {reviews.recent.length === 0 ? (
        <div className="empty-state"><p>No reviews yet</p></div>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {reviews.recent.map((r) => (
            <li key={`${r.store}-${r.review_id}`} style={{ padding: '14px 20px', borderBottom: '1px solid var(--rule-table)' }}>
              <div style={{ display: 'flex', gap: 12, alignItems: 'baseline', flexWrap: 'wrap' }}>
                <span aria-label={`${r.rating} of 5 stars`} style={{ color: 'var(--ink)', letterSpacing: 1 }}>{stars(r.rating)}</span>
                {r.title && <strong>{r.title}</strong>}
                <span className="sp-muted" style={{ fontSize: 12 }}>
                  {[r.author, r.territory, r.app_version && `v${r.app_version}`, fmtDate(r.created_at)].filter(Boolean).join(' · ')}
                </span>
              </div>
              {r.body && <p style={{ margin: '6px 0 0', fontSize: 14, lineHeight: 1.5 }}>{r.body}</p>}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function StoreReport({ data, siteId }) {
  if (data.kind === 'extension') return <ExtensionReport data={data} siteId={siteId} />;
  const ios = data.kind === 'ios_app';
  const t = data.totals;
  const hasData = data.daily.length > 0 || data.reviews.recent.length > 0;

  if (!data.link || !hasData) {
    return (
      <div className="panel" style={{ padding: 48, textAlign: 'center' }}>
        <h2 className="sp-h2" style={{ margin: '0 0 8px' }}>{data.link ? 'No store data yet' : 'Not linked to a store app yet'}</h2>
        <p style={{ margin: '0 0 24px', color: 'var(--text-muted)' }}>
          {data.link?.lastError ||
            `Connect ${ios ? 'App Store Connect' : 'Google Play'} in Settings → Integrations, then sync this app from its settings.`}
        </p>
        <Link href={`/analytics/${siteId}/settings`} className="btn btn-primary">Open app settings</Link>
      </div>
    );
  }

  const metrics = [
    { label: ios ? 'First-time downloads' : 'Installs', value: t.installs, change: t.changes.installs ?? undefined },
    ios
      ? { label: 'Re-downloads', value: t.redownloads }
      : { label: 'Uninstalls', value: t.uninstalls, change: t.changes.uninstalls ?? undefined, lowerIsBetter: true },
    { label: 'Updates', value: t.updates },
    { label: 'Rating', value: t.rating?.average ?? null },
  ];
  if (ios) {
    metrics.push({ label: 'In-app purchases', value: t.iap_units });
    metrics.push({ label: 'Proceeds', value: t.proceeds[0] ? money(t.proceeds[0].amount, t.proceeds[0].currency, 0) : money(0, 'USD', 0) });
  } else {
    metrics.push({ label: 'Active devices', value: t.activeDevices?.value ?? null });
    metrics.push({ label: 'Crash rate', value: data.vitals ? pct(data.vitals.crash_rate) : '—' });
  }

  return (
    <>
      <MetricStrip metrics={metrics} />
      {data.link.lastError && <div className="sp-notice" role="status" style={{ margin: '16px 0' }}>{data.link.lastError}</div>}

      <div className="panel" style={{ margin: '20px 0' }}>
        <div className="chart-panel-header">
          <span className="chart-panel-hint">{ios ? 'First-time downloads per day' : 'Installs per day'}{ios ? '' : '. Play Console posts these a few days late.'}</span>
        </div>
        <TimeSeriesChart data={data.daily.map((d) => ({ date: d.date, installs: d.installs || 0 }))} dataKey="installs" range={data.range} emptyText="No installs in this period" />
      </div>

      <div className="grid-2">
        <Panel title="Installs by country">
          {data.countries.length === 0 ? (
            <div className="empty-state"><p>No country data for this period</p></div>
          ) : (
            <table className="journey-table">
              <thead><tr><th>Country</th><th style={{ textAlign: 'right' }}>{ios ? 'Downloads' : 'Installs'}</th></tr></thead>
              <tbody>
                {data.countries.map((c) => (
                  <tr key={c.country}>
                    <td><span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><CountryFlag code={c.country} size="s" />{getCountryName(c.country) || c.country}</span></td>
                    <td style={{ textAlign: 'right' }}>{Number(c.installs).toLocaleString('en-US')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        {ios ? (
          <Panel title="Proceeds by currency">
            {t.proceeds.length === 0 ? (
              <div className="empty-state"><p>No proceeds in this period</p></div>
            ) : (
              <table className="journey-table">
                <thead><tr><th>Currency</th><th style={{ textAlign: 'right' }}>Proceeds</th></tr></thead>
                <tbody>
                  {t.proceeds.map((p) => (
                    <tr key={p.currency}><td>{p.currency}</td><td style={{ textAlign: 'right' }}>{money(p.amount, p.currency)}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        ) : (
          <Panel title="Stability">
            {!data.vitals ? (
              <div className="empty-state"><p>No vitals for this period</p></div>
            ) : (
              <table className="journey-table">
                <tbody>
                  <tr><td>Crash rate</td><td style={{ textAlign: 'right' }}>{pct(data.vitals.crash_rate)}</td></tr>
                  <tr><td>User-perceived crash rate</td><td style={{ textAlign: 'right' }}>{pct(data.vitals.user_crash_rate)}</td></tr>
                  <tr><td>ANR rate</td><td style={{ textAlign: 'right' }}>{pct(data.vitals.anr_rate)}</td></tr>
                  <tr><td>User-perceived ANR rate</td><td style={{ textAlign: 'right' }}>{pct(data.vitals.user_anr_rate)}</td></tr>
                  <tr><td className="sp-muted" colSpan={2} style={{ fontSize: 12 }}>Google flags apps above 1.09% user-perceived crashes or 0.47% ANRs.</td></tr>
                </tbody>
              </table>
            )}
          </Panel>
        )}
      </div>

      <Reviews reviews={data.reviews} />
    </>
  );
}
