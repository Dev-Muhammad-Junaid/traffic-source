/**
 * One ruled row of a settings sheet: number, serif title and a short note on
 * the left, the controls on the right. Rows stack edge to edge inside the
 * sheet, the way the portfolio stacks its sections.
 */
export default function SettingsSection({ number, title, description, children, tone, id }) {
  return (
    <section className={`sp-setting${tone === 'danger' ? ' is-danger' : ''}`} aria-labelledby={id ? `${id}-title` : undefined} id={id}>
      <header className="sp-setting-side">
        {number && <div className="sp-kicker">{number}</div>}
        <h2 className="sp-setting-title" id={id ? `${id}-title` : undefined}>
          {title}
        </h2>
        {description && <div className="sp-setting-note">{description}</div>}
      </header>
      <div className="sp-setting-body">{children}</div>
    </section>
  );
}

/** A one-line confirmation or error under a form. */
export function Notice({ kind = 'ok', children }) {
  if (!children) return null;
  return (
    <div className={`sp-notice${kind === 'error' ? ' is-error' : ''}`} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}
