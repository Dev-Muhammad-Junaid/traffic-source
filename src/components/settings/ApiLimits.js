import { useEffect, useState } from 'react';
import SettingsSection, { Notice } from './SettingsSection';

/** Settings → Integrations: today's API calls per platform and any cooldown. */
export default function ApiLimits() {
  const [providers, setProviders] = useState(null);

  const load = async () => {
    const res = await fetch('/api/settings/integrations/limits');
    if (res.ok) setProviders((await res.json()).providers);
  };
  useEffect(() => { load(); }, []);

  const clear = async (provider) => {
    await fetch(`/api/settings/integrations/limits?provider=${encodeURIComponent(provider)}`, { method: 'DELETE' });
    load();
  };

  if (!providers) return null;
  return (
    <SettingsSection
      number="06 / Limits"
      title="API limits"
      description={<>Calls made today (UTC) against a safe daily budget. When a platform says to slow down, syncs pause until the time shown and the next scheduled run carries on.</>}
    >
      <div className="sp-table-wrap">
      <table className="data-table" style={{ width: '100%', minWidth: 460, fontSize: 13 }}>
        <thead>
          <tr><th style={{ textAlign: 'left' }}>Platform</th><th style={{ textAlign: 'right' }}>Calls today</th><th style={{ textAlign: 'left' }}>Status</th><th /></tr>
        </thead>
        <tbody>
          {providers.map((p) => (
            <tr key={p.provider}>
              <td>{p.label}</td>
              <td style={{ textAlign: 'right' }}>{p.calls} / {p.daily_cap}</td>
              <td>{p.cooldown_until ? `Paused until ${p.cooldown_until} UTC` : p.remaining === 0 ? 'Daily budget used' : 'OK'}</td>
              <td style={{ textAlign: 'right' }}>
                {p.cooldown_until && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => clear(p.provider)}>Resume now</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </SettingsSection>
  );
}
