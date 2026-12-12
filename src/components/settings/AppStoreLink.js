import { useEffect, useState } from 'react';
import Link from 'next/link';
import SettingsSection, { Notice } from './SettingsSection';

function when(sqlTime) {
  if (!sqlTime) return null;
  const d = new Date(`${String(sqlTime).replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime()) ? sqlTime : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

const COPY = {
  app_store: {
    title: 'App Store',
    service: 'App Store Connect',
    description: 'Downloads, proceeds, reviews and ratings come from App Store Connect, synced daily.',
    label: 'Apple ID of the app',
    placeholder: '6833135509 or the App Store link',
  },
  mac_app_store: {
    title: 'Mac App Store (Safari)',
    service: 'App Store Connect',
    description:
      'The Safari version ships as a Mac app. Its downloads, proceeds, reviews and rating come from App Store Connect, synced daily. Leave empty if it is not on Safari.',
    label: 'Apple ID of the Mac app',
    placeholder: '6818551041 or the App Store link',
  },
  google_play: {
    title: 'Google Play',
    service: 'Google Play',
    description: 'Installs, ratings, reviews and crash rates come from Play Console, synced daily. Play Console posts installs a few days late.',
    label: 'Package name',
    placeholder: 'com.example.app',
  },
  chrome_web_store: {
    title: 'Chrome Web Store',
    service: 'Chrome Web Store',
    description:
      'Users and rating are read from the public listing once a day (Google has no API for them), so growth builds up from the first sync. Leave empty if it is not on Chrome.',
    label: 'Extension ID or store link',
    placeholder: 'chromewebstore.google.com/detail/…',
  },
};

/**
 * One store listing of an app or extension product, and its sync state.
 * `store` picks which: an extension has a Chrome Web Store and a Mac App Store card.
 */
export default function AppStoreLink({ siteId, kind, store: storeProp, number = '02 / Store' }) {
  const store = storeProp || (kind === 'ios_app' ? 'app_store' : 'google_play');
  const optional = kind === 'extension';
  const copy = COPY[store === 'app_store' && kind === 'extension' ? 'mac_app_store' : store];
  const ios = store === 'app_store';
  const storeName = copy.service;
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
    const mine = body.stores?.find((s) => s.store === store) || {};
    setData(mine);
    setRef(mine.link?.appRef || mine.detected || '');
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
      body: JSON.stringify({ store, appRef: ref }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setErr(body.error || 'Could not save');
    const mine = body.stores?.find((s) => s.store === store) || {};
    setData(mine);
    setRef(mine.link?.appRef || '');
    setMsg('Saved. Sync to pull its data.');
  };

  const remove = async () => {
    if (!confirm(`Remove the ${copy.title} listing? Its numbers are removed from the Store tab too.`)) return;
    setBusy(true);
    setErr('');
    setMsg('');
    const res = await fetch(`/api/sites/${siteId}/app?store=${store}`, { method: 'DELETE' });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setErr(body.error || 'Could not remove');
    setData(body.stores?.find((s) => s.store === store) || {});
    setRef('');
    setMsg('Removed.');
  };

  const syncNow = async () => {
    setBusy(true);
    setErr('');
    setMsg('');
    const res = await fetch(`/api/sites/${siteId}/app/sync`, { method: 'POST' });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    const mine = body.links?.find((l) => l.store === store) || body;
    if (!res.ok || mine.status === 'error') setErr(mine.last_error || body.error || 'Sync failed');
    else setMsg(mine.last_error ? `Synced. ${mine.last_error}` : 'Synced.');
    load();
  };

  const link = data?.link;
  const status = !link && optional
    ? <span className="sp-meta sp-status-wait">Not on this store</span>
    : !data?.connected
    ? <span className="sp-meta sp-status-wait">{storeName} not connected</span>
    : link?.status === 'error'
      ? <span className="sp-meta sp-status-bad">Sync failed</span>
      : link?.lastSyncAt
        ? <span className="sp-meta sp-status-ok">Synced</span>
        : <span className="sp-meta sp-status-wait">Not synced yet</span>;

  return (
    <SettingsSection
      number={number}
      title={copy.title}
      description={copy.description}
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
              {ios ? 'Apple' : 'Android'} app then syncs on its own.
            </p>
          )}
          <form className="sp-field-row" onSubmit={save}>
            <div className="form-group">
              <label htmlFor={`app-ref-${store}`}>{copy.label}</label>
              <input
                id={`app-ref-${store}`}
                value={ref}
                onChange={(e) => setRef(e.target.value)}
                placeholder={copy.placeholder}
                required
              />
            </div>
            <button type="submit" className="btn btn-secondary" disabled={busy || !ref || ref === link?.appRef}>
              Save
            </button>
            <button type="button" className="btn btn-primary" onClick={syncNow} disabled={busy || !data.connected || !link}>
              {busy ? 'Working…' : 'Sync now'}
            </button>
            {optional && link && (
              <button type="button" className="btn btn-ghost" onClick={remove} disabled={busy}>
                Remove
              </button>
            )}
          </form>
        </>
      )}
    </SettingsSection>
  );
}
