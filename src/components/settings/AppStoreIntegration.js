import { useEffect, useState } from 'react';
import SettingsSection, { Notice } from './SettingsSection';

/** App Store Connect API key for iOS app products. */
export default function AppStoreIntegration({ number = '04' }) {
  const [state, setState] = useState(null);
  const [form, setForm] = useState({ issuerId: '', keyId: '', privateKey: '', vendorNumber: '' });
  const [vendor, setVendor] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    const res = await fetch('/api/settings/integrations/app-store');
    const body = res.ok ? await res.json() : { configured: false };
    setState(body);
    setVendor(body.vendorNumber || '');
  };

  useEffect(() => {
    load();
  }, []);

  const post = async (payload) => {
    setBusy(true);
    setErr('');
    setMsg('');
    const res = await fetch('/api/settings/integrations/app-store', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setErr(body.error || 'The key was rejected');
      return;
    }
    const names = (body.apps || []).map((a) => a.name).filter(Boolean);
    setMsg(`Connected. ${names.length} app${names.length === 1 ? '' : 's'} on this account${names.length ? `: ${names.slice(0, 6).join(', ')}${names.length > 6 ? '…' : ''}` : ''}. Sync started.`);
    setForm({ issuerId: '', keyId: '', privateKey: '', vendorNumber: '' });
    load();
  };

  const remove = async () => {
    if (!confirm('Remove the App Store Connect key? iOS apps stop syncing.')) return;
    await fetch('/api/settings/integrations/app-store', { method: 'DELETE' });
    setMsg('');
    load();
  };

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <SettingsSection
      number={`${number} / Apple`}
      title="App Store Connect"
      description={
        <>
          Downloads, re-downloads, updates, in-app purchases, proceeds, reviews and ratings for your iOS apps. One API key
          covers every app on the account.
        </>
      }
    >
      <Notice>{msg}</Notice>
      <Notice kind="error">{err}</Notice>
      {!state && <div className="loading-inline"><div className="loading-spinner" /></div>}

      {state?.configured && (
        <>
          <div className="sp-status">
            <span className="sp-meta sp-status-ok">Key saved</span>
            <span className="sp-muted" style={{ fontSize: 13 }}>Key {state.keyId}, issuer {state.issuerId}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={remove}>Remove</button>
          </div>
          <form
            className="sp-field-row"
            onSubmit={(e) => {
              e.preventDefault();
              post({ vendorNumber: vendor });
            }}
          >
            <div className="form-group">
              <label htmlFor="asc-vendor-edit">Vendor number</label>
              <input id="asc-vendor-edit" value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="85012345" inputMode="numeric" />
            </div>
            <button type="submit" className="btn btn-secondary" disabled={busy || vendor === (state.vendorNumber || '')}>
              Save vendor number
            </button>
          </form>
          {!state.vendorNumber && (
            <p className="sp-muted" style={{ fontSize: 13 }}>Without the vendor number only reviews and ratings sync, not downloads or proceeds.</p>
          )}
        </>
      )}

      {state && (
        <details open={!state.configured}>
          <summary className="sp-meta" style={{ cursor: 'pointer', margin: '8px 0' }}>{state.configured ? 'Replace the key' : 'How to connect'}</summary>
          <ol className="sp-steps" style={{ margin: '8px 0 16px' }}>
            <li>In App Store Connect open <strong>Users and Access → Integrations → App Store Connect API</strong>, tab <strong>Team Keys</strong>.</li>
            <li>Generate a key with the <strong>Admin</strong> role (Finance or Sales can read sales but not reviews). Download the .p8 file; Apple shows it once.</li>
            <li>Copy the <strong>Issuer ID</strong> above the list and the key's <strong>Key ID</strong>.</li>
            <li>The vendor number is in <strong>Payments and Financial Reports</strong>, top left.</li>
          </ol>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              post(form);
            }}
          >
            <div className="sp-field-row">
              <div className="form-group">
                <label htmlFor="asc-issuer">Issuer ID</label>
                <input id="asc-issuer" value={form.issuerId} onChange={set('issuerId')} placeholder="57246542-96fe-1a63-e053-0824d011072a" autoComplete="off" required />
              </div>
              <div className="form-group">
                <label htmlFor="asc-key">Key ID</label>
                <input id="asc-key" value={form.keyId} onChange={set('keyId')} placeholder="2X9R4HXF34" autoComplete="off" required />
              </div>
              <div className="form-group">
                <label htmlFor="asc-vendor">Vendor number</label>
                <input id="asc-vendor" value={form.vendorNumber} onChange={set('vendorNumber')} placeholder="85012345" inputMode="numeric" autoComplete="off" />
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="asc-p8">Private key (.p8 file contents)</label>
              <textarea
                id="asc-p8"
                value={form.privateKey}
                onChange={set('privateKey')}
                rows={5}
                placeholder={'-----BEGIN PRIVATE KEY-----\n…\n-----END PRIVATE KEY-----'}
                spellCheck={false}
                autoComplete="off"
                style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Checking with Apple…' : state.configured ? 'Replace key' : 'Connect App Store Connect'}
            </button>
          </form>
        </details>
      )}
    </SettingsSection>
  );
}
