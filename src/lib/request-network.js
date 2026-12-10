import { getCloudflareContext } from '@opennextjs/cloudflare';

/** Country, city and network for a request, from Cloudflare's metadata. */
export function networkFromRequest(req) {
  let cf = {};
  try {
    cf = getCloudflareContext()?.cf || {};
  } catch {
    // Local Node has no Cloudflare request metadata.
  }
  const header = (name) => req.headers[name] || null;
  const asn = cf.asn ? `AS${cf.asn}` : null;
  const isp = cf.asOrganization ? String(cf.asOrganization).slice(0, 120) : null;
  return {
    country: header('cf-ipcountry') || cf.country || null,
    city: header('cf-ipcity') || cf.city || null,
    continent: header('cf-ipcontinent') || cf.continent || null,
    region: cf.region || header('cf-region') || null,
    timezone: cf.timezone || header('cf-timezone') || null,
    isp,
    asn,
  };
}

/** The visitor's IP address, or null. */
export function clientIp(req) {
  const cf = req.headers['cf-connecting-ip'];
  const forwarded = req.headers['x-forwarded-for'];
  const real = req.headers['x-real-ip'];
  const raw = cf || (forwarded ? String(forwarded).split(',')[0].trim() : '') || real || '';
  const ip = String(raw).trim();
  if (!ip || ip.length > 45) return null;
  return ip;
}
