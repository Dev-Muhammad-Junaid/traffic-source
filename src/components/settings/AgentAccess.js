import { useCallback, useEffect, useState } from 'react';

function fmt(ts) {
  if (!ts) return 'Never';
  return new Date(ts.replace(' ', 'T') + 'Z').toLocaleString();
}

/**
 * Site settings card: create, list and revoke read-only agent tokens.
 * The plain token is only in component state right after creation.
 */
export default function AgentAccess({ siteId }) {
  const [tokens, setTokens] = useState([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/sites/${siteId}/agent-tokens`);
    if (res.ok) setTokens((await res.json()).tokens || []);
  }, [siteId]);

  useEffect(() => {
    if (siteId) load();
  }, [siteId, load]);

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/sites/${siteId}/agent-tokens`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name || 'Agent' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create token');
      setCreated(data);
      setName('');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (id) => {
    if (!confirm('Revoke this token? Agents using it will stop working.')) return;
    await fetch(`/api/sites/${siteId}/agent-tokens/${id}`, { method: 'DELETE' });
    if (created?.record?.id === id) setCreated(null);
    await load();
  };

  const copy = (text) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const example = `curl -H "Authorization: Bearer ${created?.token || 'tsa_…'}" \\\n  "${origin}/api/agent/summary?days=7"`;

  return (
    <div className="panel" style={{ marginBottom: 20 }}>
      <div className="panel-header">
        <div className="panel-tabs">
          <button className="panel-tab active">Agent Access</button>
        </div>
      </div>
      <div className="panel-body" style={{ padding: 20 }}>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>
          Read-only tokens for AI agents (for example a Claude Managed Agent). A token can read this site&apos;s
          traffic, Search Console and Bing data from <code>/api/agent/*</code>. It cannot change anything or see other sites.
        </p>

        {error && <div className="auth-error" style={{ marginBottom: 12 }}>{error}</div>}

        {created && (
          <div style={{ padding: 12, background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, marginBottom: 16 }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
              Copy this token now. It won&apos;t be shown again.
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <code style={{ flex: 1, padding: '8px 12px', background: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: 6, fontSize: 13, overflow: 'auto', color: 'var(--text)' }}>
                {created.token}
              </code>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => copy(created.token)}>
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
            <pre style={{ fontSize: 12, marginTop: 10, whiteSpace: 'pre-wrap', color: 'var(--text-secondary)' }}>{example}</pre>
          </div>
        )}

        <form onSubmit={create} style={{ display: 'flex', gap: 8, alignItems: 'flex-end', marginBottom: 16 }}>
          <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
            <label>Token name</label>
            <input type="text" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="widgetsflow-seo agent" />
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy} style={{ height: 38 }}>
            {busy ? 'Creating...' : 'Create token'}
          </button>
        </form>

        {tokens.length > 0 && (
          <table className="data-table" style={{ width: '100%', fontSize: 13 }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left' }}>Name</th>
                <th style={{ textAlign: 'left' }}>Token</th>
                <th style={{ textAlign: 'left' }}>Created</th>
                <th style={{ textAlign: 'left' }}>Last used</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {tokens.map((t) => (
                <tr key={t.id} style={{ opacity: t.revoked_at ? 0.5 : 1 }}>
                  <td>{t.name}</td>
                  <td><code>{t.token_prefix}…</code></td>
                  <td>{fmt(t.created_at)}</td>
                  <td>{fmt(t.last_used_at)}</td>
                  <td style={{ textAlign: 'right' }}>
                    {t.revoked_at ? (
                      <span style={{ color: 'var(--text-muted)' }}>Revoked</span>
                    ) : (
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => revoke(t.id)}>Revoke</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
