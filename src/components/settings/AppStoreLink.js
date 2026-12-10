import { useEffect, useState } from 'react';
import Link from 'next/link';
import SettingsSection, { Notice } from './SettingsSection';

function when(sqlTime) {
  if (!sqlTime) return null;
  const d = new Date(`${String(sqlTime).replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime()) ? sqlTime : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** Which App Store / Google Play app an app product reads, and its sync state. */
export default function AppStoreLink({ siteId, kind, number = '02 / Store' }) {
  const ios = kind === 'ios_app';
  const storeName = ios ? 'App Store Connect' : 'Google Play';
  const [data, setData] = useState(null);
  const [ref, setRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    const res = await fetch(`/api/sites/${siteId}/app`);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(body.error || 'Could not load the store link');
      setData({});
      return;
    }
    setData(body);
    setRef(body.link?.appRef || body.detected || '');
  };

  useEffect(() => {
    if (siteId) load();
  }, [siteId]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setMsg('');
    const res = await fetch(`/api/sites/${siteId}/app`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ appRef: ref }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setErr(body.error || 'Could not save');
    setData(body);
    setRef(body.link?.appRef || '');
    setMsg('Saved. Sync to pull its data.');
  };

  const syncNow = async () => {
    setBusy(true);
    setErr('');
    setMsg('');
    const res = await fetch(`/api/sites/${siteId}/app/sync`, { method: 'POST' });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) setErr(body.last_error || body.error || 'Sync failed');
    else setMsg(body.last_error ? `Synced. ${body.last_error}` : 'Synced.');
    load();
  };

  const link = data?.link;
  const status = !data?.connected
    ? <span className="sp-meta sp-status-wait">{storeName} not connected</span>
    : link?.status === 'error'
      ? <span className="sp-meta sp-status-bad">Sync failed</span>
      : link?.lastSyncAt
        ? <span className="sp-meta sp-status-ok">Synced</span>
        : <span className="sp-meta sp-status-wait">Not synced yet</span>;

  return (
    <SettingsSection
      number={number}
      title={ios ? 'App Store' : 'Google Play'}
      description={
        ios
          ? 'Downloads, proceeds, reviews and ratings come from App Store Connect, synced daily.'
          : 'Installs, ratings, reviews and crash rates come from Play Console, synced daily. Play Console posts installs a few days late.'
      }
    >
      <Notice>{msg}</Notice>
      <Notice kind="error">{err}</Notice>
      {!data && <div className="loading-inline"><div className="loading-spinner" /></div>}
      {data && (
        <>
          <div className="sp-status">
            {status}
            <span className="sp-muted" style={{ fontSize: 13 }}>
              {link?.appName ? `${link.appName}. ` : ''}
              {link?.lastSyncAt ? `Last sync ${when(link.lastSyncAt)}.` : ''}
            </span>
          </div>
          {link?.lastError && link.status !== 'error' && <p className="sp-muted" style={{ fontSize: 13 }}>{link.lastError}</p>}
          {link?.status === 'error' && link.lastError && <Notice kind="error">{link.lastError}</Notice>}
          {!data.connected && (
            <p style={{ fontSize: 14 }}>
              Connect {storeName} once in <Link href="/settings?tab=integrations">Settings → Integrations</Link>. Every{' '}
              {ios ? 'iOS' : 'Android'} app then syncs on its own.
            </p>
          )}
          <form className="sp-field-row" onSubmit={save}>
            <div className="form-group">
              <label htmlFor="app-ref">{ios ? 'Apple ID of the app' : 'Package name'}</label>
              <input
                id="app-ref"
                value={ref}
                onChange={(e) => setRef(e.target.value)}
                placeholder={ios ? '6833135509 or the App Store link' : 'com.example.app'}
                required
              />
            </div>
            <button type="submit" className="btn btn-secondary" disabled={busy || !ref || ref === link?.appRef}>
              Save
            </button>
            <button type="button" className="btn btn-primary" onClick={syncNow} disabled={busy || !data.connected || !link}>
              {busy ? 'Working…' : 'Sync now'}
            </button>
          </form>
        </>
      )}
    </SettingsSection>
  );
}
