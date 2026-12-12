import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import DashboardLayout from '@/components/layout/DashboardLayout';
import AgentAccess from '@/components/settings/AgentAccess';
import CalBookingLink from '@/components/settings/CalBookingLink';
import AppStoreLink from '@/components/settings/AppStoreLink';
import SetupChecklist from '@/components/ui/SetupChecklist';
import SettingsSection, { Notice } from '@/components/settings/SettingsSection';
import { SITE_KINDS } from '@/lib/site-kinds';
import { invalidateSites } from '@/hooks/useSites';
import { pageTitle } from '@/lib/brand';

function highlightCode(code, highlightPatterns = []) {
  let html = code
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const TOKEN_RE =
    /('(?:[^'\\]|\\.)*')|("(?:[^"\\]|\\.)*")|(\b(?:const|let|var|await|async|function|return|if|else|import|from|export|default|new)\b)|(&lt;\/?[\w-]+)|(\b(?:true|false|null|undefined)\b)/g;

  return html
    .split('\n')
    .map((line) => {
      const trimmed = line.trimStart();
      const isHighlighted = highlightPatterns.some((p) => trimmed.includes(p));

      let tokenized;
      if (trimmed.startsWith('//') || trimmed.startsWith('&lt;!--')) {
        tokenized = '<span class="hl-comment">' + line + '</span>';
      } else {
        tokenized = line.replace(TOKEN_RE, (match, sq, dq, kw, tag, lit) => {
          if (sq || dq) return '<span class="hl-string">' + match + '</span>';
          if (kw) return '<span class="hl-keyword">' + match + '</span>';
          if (tag) return '<span class="hl-tag">' + match + '</span>';
          if (lit) return '<span class="hl-literal">' + match + '</span>';
          return match;
        });
      }

      if (isHighlighted) {
        return '<span class="hl-line">' + tokenized + '</span>';
      }
      return tokenized;
    })
    .join('\n');
}

function CodeBlock({ code, onCopy, highlightPatterns }) {
  const highlighted = useMemo(() => highlightCode(code, highlightPatterns), [code, highlightPatterns]);
  return (
    <div className="code-block">
      <button className="copy-btn" onClick={onCopy}>Copy</button>
      <pre><code dangerouslySetInnerHTML={{ __html: highlighted }} /></pre>
    </div>
  );
}

export default function SiteSettings() {
  const router = useRouter();
  const { siteId } = router.query;

  const [site, setSite] = useState(null);
  const [loading, setLoading] = useState(true);
  const [snippetData, setSnippetData] = useState(null);
  const [stripeSecretKey, setStripeSecretKey] = useState('');
  const [stripeSaving, setStripeSaving] = useState(false);
  const [stripeMessage, setStripeMessage] = useState('');
  const [stripeError, setStripeError] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [publicSlug, setPublicSlug] = useState('');
  const [shareSaving, setShareSaving] = useState(false);
  const [shareMessage, setShareMessage] = useState('');
  const [shareError, setShareError] = useState('');
  const [shareCopied, setShareCopied] = useState(false);

  useEffect(() => {
    if (!siteId) return;
    (async () => {
      try {
        const [siteRes, snippetRes] = await Promise.all([
          fetch(`/api/sites/${siteId}`),
          fetch(`/api/sites/${siteId}/snippet`),
        ]);
        if (siteRes.ok) {
          const data = await siteRes.json();
          setSite(data.site);
          setStripeSecretKey(data.site.stripe_secret_key || '');
          setIsPublic(!!data.site.is_public);
          setPublicSlug(data.site.public_slug || '');
        }
        if (snippetRes.ok) {
          setSnippetData(await snippetRes.json());
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [siteId]);

  const handleSaveStripe = async (e) => {
    e.preventDefault();
    setStripeSaving(true);
    setStripeMessage('');
    setStripeError('');
    try {
      const body = {};
      if (stripeSecretKey && !stripeSecretKey.startsWith('••••')) {
        body.stripe_secret_key = stripeSecretKey;
      }
      if (Object.keys(body).length === 0) {
        setStripeMessage('No changes to save');
        return;
      }
      const res = await fetch(`/api/sites/${siteId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setStripeSecretKey(data.site.stripe_secret_key || '');
      setSite(data.site);
      setStripeMessage('Stripe key saved');
    } catch (err) {
      setStripeError(err.message);
    } finally {
      setStripeSaving(false);
    }
  };

  const handleRemoveStripe = async () => {
    if (!confirm('Remove the Stripe key? Payments stop syncing; conversions already counted stay.')) return;
    setStripeSaving(true);
    setStripeMessage('');
    setStripeError('');
    try {
      const res = await fetch(`/api/sites/${siteId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stripe_secret_key: '' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setStripeSecretKey('');
      setSite(data.site);
      setStripeMessage('Stripe key removed');
    } catch (err) {
      setStripeError(err.message);
    } finally {
      setStripeSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm('Delete this site and all its data?')) return;
    await fetch(`/api/sites/${siteId}`, { method: 'DELETE' });
    router.push('/sites');
  };

  const handleTogglePublic = async (enable) => {
    setShareSaving(true);
    setShareMessage('');
    setShareError('');
    try {
      const body = { is_public: enable };
      if (enable && publicSlug) body.public_slug = publicSlug;
      const res = await fetch(`/api/sites/${siteId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setIsPublic(!!data.site.is_public);
      setPublicSlug(data.site.public_slug || '');
      setSite(data.site);
      setShareMessage(enable ? 'Public analytics enabled.' : 'Public analytics disabled.');
    } catch (err) {
      setShareError(err.message);
    } finally {
      setShareSaving(false);
    }
  };

  const handleUpdateSlug = async (e) => {
    e.preventDefault();
    setShareSaving(true);
    setShareMessage('');
    setShareError('');
    try {
      const res = await fetch(`/api/sites/${siteId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ public_slug: publicSlug }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setPublicSlug(data.site.public_slug || '');
      setSite(data.site);
      setShareMessage('Slug updated.');
    } catch (err) {
      setShareError(err.message);
    } finally {
      setShareSaving(false);
    }
  };

  const copyShareUrl = () => {
    const url = `${window.location.origin}/shared/${publicSlug}`;
    navigator.clipboard.writeText(url);
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 1500);
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
  };

  if (loading || !site) {
    return (
      <>
        <Head><title>{pageTitle('Settings')}</title></Head>
        <DashboardLayout siteId={siteId}>
          <div className="loading-inline"><div className="loading-spinner" /></div>
        </DashboardLayout>
      </>
    );
  }

  // Section numbers follow what this kind of product shows.
  const kind = site.kind || 'website';
  const isWebsite = kind === 'website';
  let sectionNo = 1;
  const num = (label) => {
    sectionNo += 1;
    const n = String(sectionNo).padStart(2, '0');
    return label ? `${n} / ${label}` : n;
  };

  return (
    <>
      <Head>
        <title>{pageTitle('Settings', site.name)}</title>
      </Head>
      <DashboardLayout siteId={siteId} siteName={site.name} siteDomain={site.domain} flush>
        <div className="sp-setup-wrap">
          <SetupChecklist siteId={siteId} />
        </div>
        <ProductDetails site={site} onSaved={(next) => setSite(next)} />

        {kind === 'cal_link' && <CalBookingLink siteId={siteId} number={num('Booking link')} />}
        {(kind === 'ios_app' || kind === 'android_app') && <AppStoreLink siteId={siteId} kind={kind} number={num('Store')} />}
        {kind === 'extension' && <AppStoreLink siteId={siteId} kind={kind} store="chrome_web_store" number={num('Chrome')} />}
        {kind === 'extension' && <AppStoreLink siteId={siteId} kind={kind} store="app_store" number={num('Safari')} />}
        {kind === 'extension' && (
          <SettingsSection
            number={num('Usage')}
            title="Usage inside the extension"
            description="Extensions can't load scripts from the web, so copy the tracker file into your extension, then send a page view when a screen opens and an event when something happens. Chrome and Safari users show up in this product's Overview, split by browser. Add this dashboard's address to host_permissions if your extension's fetches are restricted."
          >
            <p style={{ fontSize: 14 }}>
              <a href="/extension-tracker.js" download>Download extension-tracker.js</a>, put it in your extension, then:
            </p>
            {(() => {
              const code = `import { createTracker } from './extension-tracker.js';

const ts = createTracker({ siteId: ${site.id}, endpoint: '${typeof window === 'undefined' ? '' : window.location.origin}' });

ts.pageview('/popup');                       // when the popup opens
ts.track('feature_used', { name: 'block' });  // when something happens`;
              return <CodeBlock code={code} onCopy={() => copyToClipboard(code)} />;
            })()}
          </SettingsSection>
        )}

        {isWebsite && (<>
        <SettingsSection
          id="tracking"
          number={num('Tracking')}
          title="Tracking code"
          description="Add the snippet before the closing </head> tag. For Stripe, pass the two tracking cookies as checkout metadata; payments then sync on their own, no webhook needed."
        >
          {snippetData ? (
            <>
              <h3>Snippet</h3>
              <CodeBlock code={snippetData.trackingSnippet} onCopy={() => copyToClipboard(snippetData.trackingSnippet)} />
              <h3>Stripe checkout</h3>
              <CodeBlock
                code={snippetData.stripeSnippet}
                onCopy={() => copyToClipboard(snippetData.stripeSnippet)}
                highlightPatterns={['metadata', 'ts_visitor_id', 'ts_session_id']}
              />
            </>
          ) : (
            <p>Could not load the snippet.</p>
          )}
        </SettingsSection>

        <SettingsSection
          id="revenue"
          number={num('Revenue')}
          title="Stripe"
          description="Your Stripe secret key, from Developers → API keys. Use a restricted key with read access to payments. It is stored encrypted, only used to read payments, and never shown again in full."
        >
          <Notice>{stripeMessage}</Notice>
          <Notice kind="error">{stripeError}</Notice>
          <form onSubmit={handleSaveStripe} className="sp-field-row">
            <div className="form-group">
              <label htmlFor="st-key">Stripe secret key</label>
              <input id="st-key" type="password" value={stripeSecretKey} onChange={(e) => setStripeSecretKey(e.target.value)} placeholder="sk_live_..." />
            </div>
            <button type="submit" className="btn btn-primary" disabled={stripeSaving}>
              {stripeSaving ? 'Saving…' : 'Save key'}
            </button>
            {site.stripe_secret_key && (
              <button type="button" className="btn btn-secondary" onClick={handleRemoveStripe} disabled={stripeSaving}>
                Remove
              </button>
            )}
          </form>
        </SettingsSection>
        </>)}

        <SettingsSection
          number={num('Sharing')}
          title="Public dashboard"
          description="A read-only page anyone with the link can open, without signing in. Revenue and conversions stay private."
        >
          <Notice>{shareMessage}</Notice>
          <Notice kind="error">{shareError}</Notice>
          <div className="sp-row-actions">
            <button
              className={`btn ${isPublic ? 'btn-secondary' : 'btn-primary'}`}
              onClick={() => handleTogglePublic(!isPublic)}
              disabled={shareSaving}
            >
              {shareSaving ? 'Saving…' : isPublic ? 'Turn sharing off' : 'Turn sharing on'}
            </button>
            <span className="sp-meta sp-muted">{isPublic ? 'Public: anyone with the link' : 'Private'}</span>
          </div>
          {isPublic && (
            <>
              <h3>Public link</h3>
              <div className="sp-copyline">
                <code>{typeof window !== 'undefined' ? `${window.location.origin}/shared/${publicSlug}` : `/shared/${publicSlug}`}</code>
                <button type="button" className="btn btn-secondary btn-sm" onClick={copyShareUrl}>
                  {shareCopied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <form onSubmit={handleUpdateSlug} className="sp-field-row">
                <div className="form-group">
                  <label htmlFor="sh-slug">Custom slug</label>
                  <input
                    id="sh-slug"
                    type="text"
                    value={publicSlug}
                    onChange={(e) => setPublicSlug(e.target.value.replace(/[^a-z0-9-]/gi, '').toLowerCase())}
                    placeholder="my-site-analytics"
                  />
                </div>
                <button type="submit" className="btn btn-secondary" disabled={shareSaving}>
                  {shareSaving ? 'Saving…' : 'Update slug'}
                </button>
              </form>
            </>
          )}
        </SettingsSection>

        <AgentAccess siteId={siteId} number={num(null)} />

        <SettingsSection
          number={num('Danger')}
          title="Delete product"
          tone="danger"
          description="Removes the product and every visit, event, sync and token that belongs to it. This cannot be undone."
        >
          <div className="sp-row-actions">
            <button className="btn btn-danger" onClick={handleDelete}>
              Delete {site.name}
            </button>
          </div>
        </SettingsSection>
      </DashboardLayout>
    </>
  );
}

// Name and kind of the product. Kind decides how the portfolio groups it.
function ProductDetails({ site, onSaved }) {
  const [name, setName] = useState(site.name || '');
  const [kind, setKind] = useState(site.kind || 'website');
  const [state, setState] = useState({ busy: false, message: '', error: '' });
  const changed = name.trim() !== (site.name || '') || kind !== (site.kind || 'website');

  const save = async (e) => {
    e.preventDefault();
    setState({ busy: true, message: '', error: '' });
    try {
      const res = await fetch(`/api/sites/${site.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), kind }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not save');
      onSaved?.(data.site);
      invalidateSites();
      setState({ busy: false, message: 'Saved', error: '' });
    } catch (err) {
      setState({ busy: false, message: '', error: err.message });
    }
  };

  return (
    <SettingsSection
      number="01 / Product"
      title="Name and kind"
      description="Kind decides how the portfolio groups this product: website, browser extension, Cal.com link, iOS or Android app."
    >
      <form className="sp-field-row" onSubmit={save}>
        <div className="form-group">
          <label htmlFor="pd-name">Name</label>
          <input id="pd-name" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="form-group">
          <label htmlFor="pd-kind">Kind</label>
          <select id="pd-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            {Object.entries(SITE_KINDS).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn btn-primary" disabled={!changed || state.busy}>
          {state.busy ? 'Saving…' : 'Save'}
        </button>
      </form>
      <Notice>{state.message}</Notice>
      <Notice kind="error">{state.error}</Notice>
    </SettingsSection>
  );
}
