/** What a tracked property is. Stored in sites.kind; 'website' is the default. */
export const SITE_KINDS = {
  website: 'Website',
  extension: 'Browser extension',
  cal_link: 'Cal.com link',
  ios_app: 'iOS app',
  android_app: 'Android app',
};

// Older names still accepted from API callers.
const ALIASES = { chrome_extension: 'extension', safari_extension: 'extension' };

export function normalizeSiteKind(value) {
  const raw = String(value || 'website').trim().toLowerCase();
  const key = ALIASES[raw] || raw;
  return Object.prototype.hasOwnProperty.call(SITE_KINDS, key) ? key : null;
}
