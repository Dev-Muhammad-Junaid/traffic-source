import { useEffect, useState } from 'react';
import SettingsSection, { Notice } from './SettingsSection';

function CopyLine({ value, label, secret }) {
  const [copied, setCopied] = useState(false);
  const [shown, setShown] = useState(!secret);
  const copy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="sp-copyline">
      <code aria-label={label}>{shown ? value : '•'.repeat(Math.min(value.length, 32))}</code>
      {secret && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShown((s) => !s)}>
          {shown ? 'Hide' : 'Show'}
        </button>
      )}
      <button type="button" className="btn btn-secondary btn-sm" onClick={copy}>
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

function when(sqlTime) {
  if (!sqlTime) return null;
  const d = new Date(`${String(sqlTime).replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime()) ? sqlTime : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** Short link and Cal.com webhook for a Cal.com booking-link product. */
export default function CalBookingLink({ siteId, number = '02 / Booking link' }) {
  const [data, setData] = useState(null);
  const [target, setTarget] = useState('');
  const [slug, setSlug] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    const res = await fetch(`/api/sites/${siteId}/cal`);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(body.error || 'Could not load the booking link');
      setData({ link: null });
      return;
    }
    setData(body);
    setTarget(body.link?.targetUrl || body.suggestedTarget || '');
    setSlug(body.link?.slug || '');
  };

  useEffect(() => {
    if (siteId) load();
  }, [siteId]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async (method, payload, done) => {
    setBusy(true);
    setErr('');
    setMsg('');
    const res = await fetch(`/api/sites/${siteId}/cal`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setErr(body.error || 'Something went wrong');
      return;
    }
    setData(body);
    setTarget(body.link?.targetUrl || body.suggestedTarget || '');
    setSlug(body.link?.slug || '');
    if (done) setMsg(done);
  };

  const section = (children) => (
    <SettingsSection
      number={number}
      title="Booking link"
      description={
        <>
          Share a short link instead of your Cal.com URL. Each click is counted here with its channel, country and device, then
          goes straight on to Cal.com. Cal.com reports each booking back, so you see which channel brought it. Booking buttons on
          your own tracked sites can skip the short link: add the tracker’s ids to the Cal.com URL on click, as metadata[ts_session]
          and metadata[ts_visitor].
        </>
      }
    >
      <Notice>{msg}</Notice>
      <Notice kind="error">{err}</Notice>
      {children}
    </SettingsSection>
  );

  if (!data) return section(<div className="loading-inline"><div className="loading-spinner" /></div>);

  const link = data.link;

  if (!link) {
    return section(
      <form
        className="sp-field-row"
        onSubmit={(e) => {
          e.preventDefault();
          send('POST', { targetUrl: target, slug: slug || undefined }, 'Booking link created. Add the webhook in Cal.com next.');
        }}
      >
        <div className="form-group">
          <label htmlFor="cal-target">Cal.com booking page</label>
          <input id="cal-target" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="cal.com/you/30min" required />
        </div>
        <div className="form-group">
          <label htmlFor="cal-slug">Short link name (optional)</label>
          <input id="cal-slug" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} placeholder="you-30min" />
        </div>
        <button type="submit" className="btn btn-primary" disabled={busy || !target}>
          {busy ? 'Creating…' : 'Create booking link'}
        </button>
      </form>
    );
  }

  const status = link.lastError
    ? <span className="sp-meta sp-status-bad">Webhook problem</span>
    : link.lastEventAt
      ? <span className="sp-meta sp-status-ok">Receiving bookings</span>
      : <span className="sp-meta sp-status-wait">Waiting for Cal.com</span>;

  return section(
    <>
      <div className="sp-status">
        {status}
        <span className="sp-muted" style={{ fontSize: 13 }}>
          {link.lastEventAt ? `Last message ${when(link.lastEventAt)}. ` : ''}
          {data.bookings.total} booking{data.bookings.total === 1 ? '' : 's'}, {data.bookings.credited} traced to a visit
        </span>
      </div>
      {link.lastError && <Notice kind="error">{link.lastError}</Notice>}

      <h3>Your short link</h3>
      <CopyLine value={link.shortUrl} label="Short link" />
      <p className="sp-muted" style={{ fontSize: 13, margin: '8px 0 0' }}>
        Use it everywhere you share the booking page. Add tags to tell places apart, for example{' '}
        <code>{`${link.shortUrl}?utm_source=newsletter`}</code>.
      </p>

      <h3>Connect Cal.com</h3>
      <ol className="sp-steps">
        <li>In Cal.com, open <strong>Settings → Developer → Webhooks</strong> and click <strong>New</strong>.</li>
        <li>
          Subscriber URL:
          <CopyLine value={link.webhookUrl} label="Webhook URL" />
        </li>
        <li>
          Secret:
          {link.webhookSecret ? <CopyLine value={link.webhookSecret} label="Webhook secret" secret /> : <em> could not be read; rotate it below.</em>}
        </li>
        <li>
          Event triggers: <strong>Booking created</strong>, <strong>Booking rescheduled</strong>, <strong>Booking cancelled</strong>,{' '}
          <strong>Booking rejected</strong> and <strong>Booking requested</strong>. Leave the custom payload template off.
        </li>
        <li>Click <strong>Ping test</strong>. The status above turns to “Receiving bookings”.</li>
      </ol>

      <h3>Booking page</h3>
      <form
        className="sp-field-row"
        onSubmit={(e) => {
          e.preventDefault();
          send('PUT', { targetUrl: target, slug }, 'Saved.');
        }}
      >
        <div className="form-group">
          <label htmlFor="cal-target-edit">Cal.com page the link opens</label>
          <input id="cal-target-edit" value={target} onChange={(e) => setTarget(e.target.value)} required />
        </div>
        <div className="form-group">
          <label htmlFor="cal-slug-edit">Short link name</label>
          <input id="cal-slug-edit" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} required />
        </div>
        <button type="submit" className="btn btn-secondary" disabled={busy || (target === link.targetUrl && slug === link.slug)}>
          Save
        </button>
      </form>

      <div className="sp-row-actions" style={{ marginTop: 16 }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={busy}
          onClick={() => {
            if (confirm('Make a new secret? Bookings stop arriving until you paste it into the webhook in Cal.com.')) {
              send('PUT', { rotateSecret: true }, 'New secret made. Paste it into the webhook in Cal.com.');
            }
          }}
        >
          New secret
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={busy}
          onClick={() => {
            if (confirm('Remove the booking link? The short link stops working. Clicks and bookings already counted stay.')) {
              send('DELETE', null, 'Booking link removed.');
            }
          }}
        >
          Remove link
        </button>
      </div>
    </>
  );
}
