import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import { pageTitle } from '@/lib/brand';
import DashboardLayout from '@/components/layout/DashboardLayout';
import TimeSeriesChart from '@/components/charts/TimeSeriesChart';
import ChannelIcon from '@/components/ui/ChannelIcon';
import { useDateRange } from '@/contexts/DateRangeContext';

export default function Ga4Page() {
  const router = useRouter();
  const { siteId } = router.query;
  const { period } = useDateRange();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!siteId) return;
    const res = await fetch(`/api/sites/${siteId}/ga4/data?period=${period}`);
    if (res.ok) setData(await res.json());
    setLoading(false);
  }, [siteId, period]);

  useEffect(() => { load(); }, [load]);

  const syncNow = async () => {
    setSyncing(true);
    setError('');
    setNote('');
    const res = await fetch(`/api/sites/${siteId}/ga4/sync`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const body = await res.json().catch(() => ({}));
    setSyncing(false);
    if (!res.ok || body.error) { setError(body.error || 'Sync failed'); load(); return; }
    setNote(`Synced ${body.startDate} to ${body.endDate}.`);
    load();
  };

  const unlink = async () => {
    if (!confirm('Unlink this GA4 property? Its synced GA4 data for this site will be deleted.')) return;
    await fetch(`/api/sites/${siteId}/ga4/link`, { method: 'DELETE' });
    load();
  };

  if (loading || !data) {
    return (
      <DashboardLayout siteId={siteId}>
        <div className="loading-inline"><div className="loading-spinner" /></div>
      </DashboardLayout>
    );
  }

  return (
    <>
      <Head><title>{pageTitle('Google Analytics', data.site?.name)}</title></Head>
      <DashboardLayout siteId={siteId} siteName={data.site?.name} siteDomain={data.site?.domain}>
        {error && <div className="auth-error" style={{ marginBottom: 16 }}>{error}</div>}
        {note && <div style={{ background: 'var(--success-light)', color: 'var(--success)', padding: '10px 14px', borderRadius: 'var(--radius)', fontSize: 13, marginBottom: 16 }}>{note}</div>}
        {!data.connected && <NotConnected />}
        {data.connected && !data.linked && <PropertyPicker siteId={siteId} email={data.email} onLinked={load} />}
        {data.connected && data.linked && <Dashboard data={data} onSync={syncNow} onUnlink={unlink} syncing={syncing} />}
      </DashboardLayout>
    </>
  );
}

function NotConnected() {
  return (
    <div className="panel" style={{ padding: 48, textAlign: 'center' }}>
      <h2 className="sp-h2" style={{ margin: '0 0 8px' }}>Google Analytics is not connected</h2>
      <p style={{ margin: '0 0 24px', color: 'var(--text-muted)' }}>
        Connect the Google account that owns your GA4 properties. It can be a different account from Search Console.
      </p>
      <a href="/settings?tab=integrations" className="btn btn-primary">Open Settings</a>
    </div>
  );
}

function PropertyPicker({ siteId, email, onLinked }) {
  const [props, setProps] = useState(null);
  const [error, setError] = useState('');
  const [manual, setManual] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const res = await fetch(`/api/sites/${siteId}/ga4/properties`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) { setError(body.error || 'Could not list properties'); setProps([]); return; }
      setProps(body.properties || []);
    })();
  }, [siteId]);

  const link = async (propertyId, propertyName) => {
    setBusy(true);
    setError('');
    const res = await fetch(`/api/sites/${siteId}/ga4/link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ propertyId, propertyName }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setError(body.error || 'Could not link'); return; }
    onLinked();
  };

  return (
    <div className="panel" style={{ padding: 32 }}>
      <h3 style={{ marginTop: 0 }}>Pick the GA4 property for this site</h3>
      <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 0 }}>Connected as {email}. Linking starts a 90-day backfill.</p>
      {error && <div className="auth-error" style={{ marginBottom: 12 }}>{error}</div>}
      {props === null && <div className="loading-inline"><div className="loading-spinner" /></div>}
      {props?.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
          {props.map((p) => (
            <button key={p.id} type="button" className={`btn ${p.suggested ? 'btn-primary' : 'btn-secondary'}`} disabled={busy}
              style={{ justifyContent: 'space-between', display: 'flex' }} onClick={() => link(p.id, p.name)}>
              <span>{p.name}</span>
              <span style={{ opacity: 0.7, fontSize: 12 }}>{p.account} · {p.id}</span>
            </button>
          ))}
        </div>
      )}
      {props?.length === 0 && !error && <p style={{ color: 'var(--text-muted)' }}>This Google account can&apos;t see any GA4 properties.</p>}
      <form onSubmit={(e) => { e.preventDefault(); link(manual); }} style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
        <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
          <label>Or enter a property ID</label>
          <input type="text" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="123456789" />
        </div>
        <button type="submit" className="btn btn-secondary" disabled={busy || !manual} style={{ height: 38 }}>Link</button>
      </form>
    </div>
  );
}

function pct(v) {
  if (v === null || v === undefined) return 'new';
  return `${v > 0 ? '+' : ''}${v}%`;
}

function Dashboard({ data, onSync, onUnlink, syncing }) {
  const t = data.totals || {};
  const chart = (data.daily || []).map((row) => ({ date: row.date, page_views: row.sessions }));
  return (
    <>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 16, fontSize: 13, color: 'var(--text-muted)' }}>
        <span>Property: <strong style={{ color: 'var(--text)' }}>{data.property_name || data.property_id}</strong> ({data.property_id})</span>
        <span>{data.window.from} → {data.window.to}</span>
        {data.last_sync_at && <span>Last sync {data.last_sync_at} UTC</span>}
        {data.status === 'syncing' && <span>Syncing…</span>}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onSync} disabled={syncing}>{syncing ? 'Syncing…' : 'Sync now'}</button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onUnlink}>Unlink</button>
        </div>
      </div>
      {data.last_error && <div className="auth-error" style={{ marginBottom: 16 }}>{data.last_error}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 20 }}>
        <Stat label="Sessions" value={t.sessions} change={pct(data.change_pct?.sessions)} />
        <Stat label="Users" value={t.users} change={pct(data.change_pct?.users)} />
        <Stat label="Pageviews" value={t.pageviews} change={pct(data.change_pct?.pageviews)} />
        <Stat label="Engagement rate" value={`${t.engagement_rate || 0}%`} />
        <Stat label="Key events" value={t.key_events} change={pct(data.change_pct?.key_events)} />
        <Stat label="AI-assistant sessions" value={data.ai_assistants?.sessions || 0} />
      </div>

      <div className="panel" style={{ marginBottom: 20 }}>
        <div className="chart-panel-header"><span className="chart-panel-hint">GA4 sessions per day</span></div>
        <TimeSeriesChart data={chart} dataKey="page_views" />
      </div>

      <div className="grid-2">
        <Table title="Channels" head={['Channel', 'Sessions', 'Engaged', 'Key events']}
          rows={(data.channels || []).map((r) => [r.channel, r.sessions, r.engaged_sessions, r.key_events])} />
        <Table title="AI assistants (GA4 sources)" head={['Assistant', 'Sessions', 'Key events']}
          rows={(data.ai_assistants?.by_assistant || []).map((r) => [<Label key={r.assistant} name={r.assistant} />, r.sessions, r.key_events])}
          empty="No sessions from AI assistants in this window" />
      </div>
      <div className="grid-2">
        <Table title="Landing pages" head={['Page', 'Sessions', 'Engagement', 'Key events']}
          rows={(data.landing_pages || []).map((r) => [r.path, r.sessions, `${r.engagement_rate}%`, r.key_events])} />
        <Table title="Source / medium" head={['Source', 'Medium', 'Sessions', 'Key events']}
          rows={(data.top_sources || []).map((r) => [<Label key={`${r.source}/${r.medium}`} name={r.source} />, r.medium, r.sessions, r.key_events])} />
      </div>
      <Table title="Pages" head={['Page', 'Views', 'Users']} rows={(data.top_pages || []).map((r) => [r.path, r.pageviews, r.users])} />
    </>
  );
}

function Label({ name }) {
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><ChannelIcon name={name} />{name}</span>;
}

function Stat({ label, value, change }) {
  return (
    <div className="panel" style={{ padding: 16 }}>
      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{label}</div>
      <div style={{ fontSize: 34, lineHeight: 1, fontFamily: 'var(--font-display)', fontWeight: 400, letterSpacing: '-0.03em' }}>{typeof value === 'number' ? value.toLocaleString() : value ?? 0}</div>
      {change && <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{change} vs previous</div>}
    </div>
  );
}

function Table({ title, head, rows, empty = 'No rows yet' }) {
  return (
    <div className="panel" style={{ marginBottom: 20 }}>
      <div className="panel-header"><div className="panel-tabs"><button className="panel-tab active">{title}</button></div></div>
      <div className="panel-body" style={{ padding: 0 }}>
        {rows.length === 0 ? <div className="empty-state"><p>{empty}</p></div> : (
          <table className="journey-table">
            <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((cells, i) => (
                <tr key={i}>
                  {cells.map((c, j) => (
                    <td key={j} style={j === 0 ? { maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis' } : undefined}>{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
