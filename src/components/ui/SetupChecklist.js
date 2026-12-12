import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

const MARK = { done: '✓', todo: '○', waiting: '…', optional: '+' };
const STATE_LABEL = { done: 'Done', todo: 'To do', waiting: 'Waiting', optional: 'Optional' };

/**
 * A product's setup steps with what is done, from /api/sites/:id/setup.
 * `compact` hides it once every required step is done (the Overview uses
 * that); otherwise it shows the full list. A website's snippet step can
 * check the install right here.
 */
export default function SetupChecklist({ siteId, compact = false }) {
  const [data, setData] = useState(null);
  const [snippet, setSnippet] = useState('');
  const [copied, setCopied] = useState(false);
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState(null);
  const [open, setOpen] = useState(true);

  const load = useCallback(async () => {
    const res = await fetch(`/api/sites/${siteId}/setup`);
    if (res.ok) setData(await res.json());
  }, [siteId]);

  useEffect(() => {
    if (siteId) load();
  }, [siteId, load]);

  // The snippet is shown right in its step, so a new website needs no other page.
  const needsSnippet = Boolean(data?.steps?.some((s) => s.key === 'snippet' && s.status !== 'done'));
  useEffect(() => {
    if (!needsSnippet || snippet) return;
    fetch(`/api/sites/${siteId}/snippet`)
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => b?.trackingSnippet && setSnippet(b.trackingSnippet))
      .catch(() => {});
  }, [needsSnippet, snippet, siteId]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the code is on screen to select by hand.
    }
  };

  const runCheck = async () => {
    setChecking(true);
    setCheck(null);
    const res = await fetch(`/api/sites/${siteId}/setup`, { method: 'POST' });
    const body = await res.json().catch(() => ({}));
    setChecking(false);
    if (!res.ok) return setCheck({ ok: false, message: body.error || 'The check failed' });
    setCheck(body.check);
    setData(body);
  };

  if (!data || (compact && data.complete)) return null;

  return (
    <section className="sp-setup" aria-labelledby={`setup-${siteId}`}>
      <header className="sp-setup-head">
        <div>
          <div className="sp-kicker">Setup</div>
          <h2 id={`setup-${siteId}`} className="sp-setup-title">
            {data.complete ? 'Set up' : data.next ? `Next: ${data.next.title}` : 'Almost there'}
          </h2>
        </div>
        <div className="sp-setup-progress sp-meta">
          {data.done} of {data.total} done
          {compact && (
            <button type="button" className="sp-link" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
              {open ? 'Hide' : 'Show'}
            </button>
          )}
        </div>
      </header>
      <div className="sp-setup-bar" aria-hidden="true">
        <span style={{ width: `${data.total ? Math.round((data.done / data.total) * 100) : 0}%` }} />
      </div>
      {open && (
        <ol className="sp-setup-steps">
          {data.steps.map((s) => (
            <li key={s.key} className={`is-${s.status}`}>
              <span className="sp-setup-mark" aria-label={STATE_LABEL[s.status]}>{MARK[s.status]}</span>
              <div className="sp-setup-body">
                <div className="sp-setup-step">
                  {s.href && s.status !== 'done' ? <Link href={s.href}>{s.title}</Link> : s.title}
                  {s.optional && s.status !== 'done' && <span className="sp-meta sp-muted"> · optional</span>}
                </div>
                {s.detail && <div className="sp-muted sp-setup-detail">{s.detail}</div>}
                {s.key === 'snippet' && s.status !== 'done' && (
                  <div className="sp-setup-snippet">
                    {snippet && (
                      <pre className="sp-setup-code">
                        <code>{snippet}</code>
                      </pre>
                    )}
                    <div className="sp-setup-actions">
                      {snippet && (
                        <button type="button" className="btn btn-secondary" onClick={copy}>
                          {copied ? 'Copied' : 'Copy snippet'}
                        </button>
                      )}
                      <button type="button" className="btn btn-primary" onClick={runCheck} disabled={checking}>
                        {checking ? 'Checking…' : 'Check install'}
                      </button>
                    </div>
                    {check && (
                      <p className={`sp-setup-check ${check.ok ? 'is-ok' : 'is-bad'}`} role="status">
                        {check.message}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
