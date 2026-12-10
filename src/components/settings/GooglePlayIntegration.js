import { useEffect, useState } from 'react';
import SettingsSection, { Notice } from './SettingsSection';

/** Google Play service account for Android app products. */
export default function GooglePlayIntegration({ number = '05' }) {
  const [state, setState] = useState(null);
  const [json, setJson] = useState('');
  const [bucket, setBucket] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    const res = await fetch('/api/settings/integrations/google-play');
    const body = res.ok ? await res.json() : { configured: false };
    setState(body);
    setBucket(body.bucket || '');
  };

  useEffect(() => {
    load();
  }, []);

  const post = async (payload) => {
    setBusy(true);
    setErr('');
    setMsg('');
    const res = await fetch('/api/settings/integrations/google-play', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setErr(body.error || 'The service account was rejected');
      return;
    }
    setMsg(
      body.bucket
        ? `Connected as ${body.email}. The reports bucket is readable${body.reports ? '' : ', but has no install reports yet'}. Sync started.`
        : `Connected as ${body.email}. Add the reports bucket to get installs and ratings.`
    );
    setJson('');
    load();
  };

  const remove = async () => {
    if (!confirm('Remove the Google Play service account? Android apps stop syncing.')) return;
    await fetch('/api/settings/integrations/google-play', { method: 'DELETE' });
    setMsg('');
    load();
  };

  return (
    <SettingsSection
      number={`${number} / Google Play`}
      title="Google Play Console"
      description={
        <>
          Installs, uninstalls, active devices, ratings, reviews and crash rates for your Android apps, read with a Google
          Cloud service account. It works whichever Google account owns the Play developer account.
        </>
      }
    >
      <Notice>{msg}</Notice>
      <Notice kind="error">{err}</Notice>
      {!state && <div className="loading-inline"><div className="loading-spinner" /></div>}

      {state?.configured && (
        <>
          <div className="sp-status">
            <span className="sp-meta sp-status-ok">Service account saved</span>
            <span className="sp-muted" style={{ fontSize: 13 }}>{state.email}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={remove}>Remove</button>
          </div>
          <form
            className="sp-field-row"
            onSubmit={(e) => {
              e.preventDefault();
              post({ bucket });
            }}
          >
            <div className="form-group">
              <label htmlFor="play-bucket-edit">Reports bucket</label>
              <input id="play-bucket-edit" value={bucket} onChange={(e) => setBucket(e.target.value)} placeholder="pubsite_prod_rev_01234567890987654321" />
            </div>
            <button type="submit" className="btn btn-secondary" disabled={busy || bucket === (state.bucket || '')}>
              {busy ? 'Checking…' : 'Save bucket'}
            </button>
          </form>
        </>
      )}

      {state && (
        <details open={!state.configured}>
          <summary className="sp-meta" style={{ cursor: 'pointer', margin: '8px 0' }}>{state.configured ? 'Replace the service account' : 'How to connect'}</summary>
          <ol className="sp-steps" style={{ margin: '8px 0 16px' }}>
            <li>
              In Google Cloud (the project of your OAuth client is fine), enable the <strong>Google Play Android Developer API</strong> and
              the <strong>Google Play Developer Reporting API</strong>.
            </li>
            <li>Create a service account under <strong>IAM &amp; Admin → Service Accounts</strong>, then add a JSON key and download it.</li>
            <li>
              In Play Console open <strong>Users and permissions</strong>, invite the service account's email, and give it
              <strong> View app information and download bulk reports</strong> (account-wide) and <strong>Reply to reviews</strong>.
            </li>
            <li>
              In Play Console open <strong>Download reports → Statistics</strong> and click <strong>Copy Cloud Storage URI</strong> for the
              reports bucket.
            </li>
          </ol>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              post({ serviceAccount: json, bucket });
            }}
          >
            <div className="form-group">
              <label htmlFor="play-json">Service account JSON key</label>
              <textarea
                id="play-json"
                value={json}
                onChange={(e) => setJson(e.target.value)}
                rows={5}
                placeholder={'{ "type": "service_account", "client_email": "…", "private_key": "…" }'}
                spellCheck={false}
                autoComplete="off"
                style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}
                required
              />
            </div>
            <div className="sp-field-row">
              <div className="form-group">
                <label htmlFor="play-bucket">Reports bucket</label>
                <input id="play-bucket" value={bucket} onChange={(e) => setBucket(e.target.value)} placeholder="gs://pubsite_prod_rev_01234567890987654321" />
              </div>
              <button type="submit" className="btn btn-primary" disabled={busy || !json}>
                {busy ? 'Checking with Google…' : state.configured ? 'Replace service account' : 'Connect Google Play'}
              </button>
            </div>
          </form>
        </details>
      )}
    </SettingsSection>
  );
}
