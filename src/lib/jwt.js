/**
 * Minimal JWT signing with WebCrypto (works on Workers and Node 20+).
 *
 *  ES256: App Store Connect API keys (.p8, PKCS#8 P-256). WebCrypto returns the
 *         raw r||s signature JWS wants, so no DER conversion is needed.
 *  RS256: Google service account keys (PKCS#8 RSA in the JSON's private_key).
 */
const subtle = () => globalThis.crypto.subtle;

export function base64url(input) {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** PEM (any label) → DER bytes. Accepts keys pasted with or without the armour lines. */
export function pemToDer(pem) {
  const body = String(pem || '')
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN [^-]+-----/g, '')
    .replace(/-----END [^-]+-----/g, '')
    .replace(/\s+/g, '');
  if (!body || /[^A-Za-z0-9+/=]/.test(body)) throw new Error('The private key is not valid PEM');
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function sign(alg, keyPem, header, claims) {
  const input = `${base64url(JSON.stringify({ ...header, alg, typ: 'JWT' }))}.${base64url(JSON.stringify(claims))}`;
  const der = pemToDer(keyPem);
  let key;
  let params;
  if (alg === 'ES256') {
    key = await subtle().importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    params = { name: 'ECDSA', hash: 'SHA-256' };
  } else if (alg === 'RS256') {
    key = await subtle().importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
    params = { name: 'RSASSA-PKCS1-v1_5' };
  } else {
    throw new Error(`Unsupported JWT algorithm ${alg}`);
  }
  const sig = await subtle().sign(params, key, new TextEncoder().encode(input));
  return `${input}.${base64url(sig)}`;
}

export const signEs256 = (keyPem, header, claims) => sign('ES256', keyPem, header, claims);
export const signRs256 = (keyPem, header, claims) => sign('RS256', keyPem, header, claims);
