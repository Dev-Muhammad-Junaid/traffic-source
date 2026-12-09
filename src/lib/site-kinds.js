/** What a tracked property is. Stored in sites.kind; 'website' is the default. */
export const SITE_KINDS = {
  website: 'Website',
  chrome_extension: 'Chrome extension',
  cal_link: 'Cal.com link',
  ios_app: 'iOS app',
  android_app: 'Android app',
};

export function normalizeSiteKind(value) {
  const key = String(value || 'website').trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(SITE_KINDS, key) ? key : null;
}
