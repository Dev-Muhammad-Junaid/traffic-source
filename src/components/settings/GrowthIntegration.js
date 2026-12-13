import { useEffect, useState } from 'react';
import SettingsSection, { Notice } from './SettingsSection';

/**
 * Keys for the Growth tab. Each is optional and adds one source. Keys are
 * stored encrypted and never sent back to the browser (only a masked hint).
 */
const KEYS = [
  {
    group: 'AI answers (AEO / GEO)',
    items: [
      { name: 'growth_openai_key', label: 'ChatGPT', help: 'OpenAI API key from platform.openai.com → API keys. About $0.02–0.05 an answer.', href: 'https://platform.openai.com/api-keys' },
      { name: 'growth_perplexity_key', label: 'Perplexity', help: 'API key from perplexity.ai → Settings → API. About $0.01 an answer.', href: 'https://www.perplexity.ai/settings/api' },
      { name: 'growth_gemini_key', label: 'Gemini', help: 'Gemini API key from Google AI Studio. 5,000 grounded searches a month are free.', href: 'https://aistudio.google.com/apikey' },
      { name: 'growth_anthropic_key', label: 'Claude', help: 'API key from the Claude Console. About $0.05–0.15 an answer.', href: 'https://platform.claude.com/settings/keys' },
    ],
  },
  {
    group: 'SEO data',
    items: [
      { name: 'growth_pagespeed_key', label: 'PageSpeed Insights', help: 'Free Google Cloud API key with the PageSpeed Insights API enabled.', href: 'https://developers.google.com/speed/docs/insights/v5/get-started#APIKey' },
      { name: 'growth_ahrefs_key', label: 'Ahrefs (free Domain Rating)', help: 'Free API key for Ahrefs’ public Domain Rating endpoint. No paid plan needed.', href: 'https://docs.ahrefs.com/en/api/reference/public' },
      { name: 'growth_openpagerank_key', label: 'Open PageRank', help: 'Free key from Keywords Everywhere: a 0–10 authority score and referring domains, 30,000 domains a month.', href: 'https://keywordseverywhere.com/account/openpagerank' },
    ],
  },
];

export default function GrowthIntegration({ number = '06' }) {
  const [state, setState] = useState(null);
  const [values, setValues] = useState({});
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    const res = await fetch('/api/settings/integrations/growth');
    if (res.ok) setState((await res.json()).keys);
  };
  useEffect(() => {
    load();
  }, []);

  const save = async (name, value) => {
    setBusy(name);
    setErr('');
    setMsg('');
    const res = await fetch('/api/settings/integrations/growth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, value }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) return setErr(body.error || 'Could not save the key');
    setMsg(value ? 'Key checked and saved.' : 'Key removed.');
    setValues({ ...values, [name]: '' });
    load();
  };

  return (
    <SettingsSection
      id="growth"
      number={`${number} / Growth`}
      title="Growth tools"
      description={<>Optional keys for the Growth tab. Each adds one source: AI answer tracking per engine, speed, and authority scores. Keys are stored encrypted and never shown again.</>}
    >
      <Notice>{msg}</Notice>
      <Notice kind="error">{err}</Notice>
      {!state && <div className="loading-inline"><div className="loading-spinner" /></div>}
      {state && KEYS.map((g) => (
        <div key={g.group} style={{ display: 'grid', gap: 14 }}>
          <div className="sp-kicker">{g.group}</div>
          {g.items.map((k) => (
            <form
              key={k.name}
              onSubmit={(e) => {
                e.preventDefault();
                save(k.name, values[k.name] || '');
              }}
              style={{ display: 'grid', gap: 6 }}
            >
              <label htmlFor={k.name} style={{ fontWeight: 600 }}>
                {k.label}{' '}
                {state[k.name] ? <span className="sp-meta sp-status-ok">Saved {state[k.name]}</span> : <span className="sp-meta sp-muted">Not set</span>}
              </label>
              <div className="sp-row-actions" style={{ flexWrap: 'nowrap' }}>
                <input
                  id={k.name}
                  className="sp-input"
                  type="password"
                  autoComplete="off"
                  value={values[k.name] || ''}
                  onChange={(e) => setValues({ ...values, [k.name]: e.target.value })}
                  placeholder={state[k.name] ? 'Paste a new key to replace it' : 'Paste the key'}
                  style={{ flex: 1, minWidth: 0 }}
                />
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy === k.name || !values[k.name]}>
                  {busy === k.name ? 'Checking…' : 'Save'}
                </button>
                {state[k.name] && (
                  <button type="button" className="btn btn-secondary btn-sm" disabled={busy === k.name} onClick={() => save(k.name, '')}>
                    Remove
                  </button>
                )}
              </div>
              <span className="sp-meta sp-muted">
                {k.help} <a className="sp-link" href={k.href} target="_blank" rel="noreferrer">Get a key</a>
              </span>
            </form>
          ))}
        </div>
      ))}
    </SettingsSection>
  );
}
