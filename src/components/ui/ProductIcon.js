import { useState } from 'react';

/** The host to take a favicon from: "cal.com/you/30min" → "cal.com". */
export function faviconHost(domain) {
  const host = String(domain || '').trim().replace(/^https?:\/\//i, '').split(/[/?#]/)[0].toLowerCase();
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(host) ? host : null;
}

// Kinds whose address is their own website. An app's or extension's address is
// a store page, whose favicon would be the store's, not the product's.
const FAVICON_KINDS = ['website', 'cal_link'];

/**
 * A product's icon: its store icon (apps and extensions), else its website's
 * favicon, else its first letter. Same favicon service as the header.
 */
export default function ProductIcon({ name, domain, kind = 'website', iconUrl, size = 32 }) {
  const host = FAVICON_KINDS.includes(kind) ? faviconHost(domain) : null;
  const src = iconUrl || (host ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64` : null);
  const [failed, setFailed] = useState(false);
  const style = { width: size, height: size, borderRadius: Math.round(size / 4.5), flex: 'none' };
  if (!src || failed) {
    return (
      <span className="sp-product-icon is-letter" style={{ ...style, fontSize: Math.round(size * 0.45) }} aria-hidden="true">
        {String(name || domain || '?').trim().charAt(0).toUpperCase()}
      </span>
    );
  }
  return <img className="sp-product-icon" src={src} alt="" width={size} height={size} style={style} loading="lazy" onError={() => setFailed(true)} />;
}
