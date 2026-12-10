/**
 * Each product's Stripe secret key, encrypted at rest.
 *
 * sites.stripe_secret_key holds the AES-256-GCM payload from crypto.js.
 * Rows saved before encryption hold the key in plain text; they are
 * recognised by Stripe's prefixes (base64 never contains "_", so a payload
 * can't be mistaken for one) and re-saved encrypted by upgradePlainStripeKeys().
 */
import { encrypt, decrypt } from './crypto';

const PLAIN = /^(sk|rk)_(live|test)_/;
const VALID = /^(sk|rk)_(live|test)_[A-Za-z0-9]{8,}$/;
export const MASK_PREFIX = '••••';

export function isPlainStripeKey(value) {
  return typeof value === 'string' && PLAIN.test(value);
}

/** The usable key from a stored value, or null if it can't be read. */
export function openStripeKey(stored) {
  if (!stored) return null;
  if (isPlainStripeKey(stored)) return stored;
  const plain = decrypt(stored);
  return isPlainStripeKey(plain) ? plain : null;
}

export function sealStripeKey(plain) {
  return plain ? encrypt(plain) : null;
}

/** "••••" plus the last four characters, for showing in settings. */
export function maskStripeKey(stored) {
  if (!stored) return null;
  const plain = openStripeKey(stored);
  return plain ? `${MASK_PREFIX}${plain.slice(-4)}` : MASK_PREFIX;
}

/**
 * What a settings save means for the key:
 *  { action: 'keep' }            masked value sent back, or the field left out
 *  { action: 'clear' }           empty value: remove the key
 *  { action: 'set', key }        a new key
 *  { error }                     not a Stripe secret key
 */
export function parseStripeKeyInput(value) {
  if (value === undefined) return { action: 'keep' };
  if (value === null) return { action: 'clear' };
  const v = String(value).trim();
  if (!v) return { action: 'clear' };
  if (v.startsWith(MASK_PREFIX)) return { action: 'keep' };
  if (!VALID.test(v)) {
    return { error: 'That is not a Stripe secret key. It starts with sk_live_ or rk_live_ (or _test_), from Developers → API keys.' };
  }
  return { action: 'set', key: v };
}

/** Re-save any key still stored in plain text. Returns how many were upgraded. */
export async function upgradePlainStripeKeys(db) {
  const rows = await db
    .prepare("SELECT id, stripe_secret_key FROM sites WHERE stripe_secret_key LIKE 'sk\\_%' ESCAPE '\\' OR stripe_secret_key LIKE 'rk\\_%' ESCAPE '\\'")
    .all();
  let upgraded = 0;
  for (const row of rows) {
    if (!isPlainStripeKey(row.stripe_secret_key)) continue;
    const sealed = sealStripeKey(row.stripe_secret_key);
    if (!sealed || openStripeKey(sealed) !== row.stripe_secret_key) continue; // never write what can't be read back
    await db
      .prepare('UPDATE sites SET stripe_secret_key = ? WHERE id = ? AND stripe_secret_key = ?')
      .run(sealed, row.id, row.stripe_secret_key);
    upgraded += 1;
  }
  return upgraded;
}
