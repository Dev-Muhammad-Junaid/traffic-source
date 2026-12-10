import { useEffect, useState } from 'react';
import SettingsSection, { Notice } from './SettingsSection';

/**
 * Settings → Integrations card for Google Analytics 4. Reuses the Google OAuth
 * client saved on the Search Console card, but connects its own Google account.
 */
export default function Ga4Integration() {
  const [status, setStatus] = useState(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const load = async () => {
    const res = await fetch('/api/settings/integrations/ga4/status');
    if (res.ok) setStatus(await res.json());
  };
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('connected') === 'ga4') setMsg('Google Analytics connected. Open a site → GA4 to pick its property.');
  }, []);

  const connect = async () => {
    setErr('');
    const res = await fetch('/api/settings/integrations/ga4/connect');
    const body = await res.json().catch(() => ({}));
    if (!res.ok) { setErr(body.error || 'Could not start'); return; }
    window.location.href = body.url;
  };

  const disconnect = async () => {
    if (!confirm('Disconnect Google Analytics? Every site’s synced GA4 data will be deleted.')) return;
    await fetch('/api/settings/integrations/ga4/disconnect', { method: 'POST' });
    load();
  };

  if (!status) return null;

  return (
    <SettingsSection
      number="02 / Google"
      title="Google Analytics 4"
      description={<>Daily GA4 reports (sessions, users, channels, sources, pages, key events) next to your own tracking.
          Uses the OAuth client above. You can connect a different Google account from Search Console.</>}
    >
      <Notice>{msg}</Notice>
      <Notice kind="error">{err}</Notice>
      {!status.configured && (
        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>Save the Google OAuth credentials in the Search Console section above first.</p>
      )}
      {status.configured && status.connected && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 13, flexWrap: 'wrap' }}>
          <span style={{ color: 'var(--success)', fontWeight: 600 }}>✓ Connected</span>
          <span style={{ color: 'var(--text-muted)' }}>{status.email}</span>
          <button type="button" className="btn btn-secondary btn-sm" style={{ marginLeft: 'auto' }} onClick={disconnect}>Disconnect</button>
        </div>
      )}
      {status.configured && !status.connected && (
        <div>
          <button type="button" className="btn btn-primary" onClick={connect}>Connect Google Analytics</button>
          <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
            One-time Google Cloud setup: enable the <strong>Google Analytics Data API</strong> and <strong>Google Analytics Admin API</strong>,
            and add the <code>analytics.readonly</code> scope to the OAuth consent screen.
          </p>
        </div>
      )}
    </SettingsSection>
  );
}
