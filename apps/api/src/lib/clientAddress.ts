/**
 * @atlas
 * @kind utils
 * @partOf primitive:requestContext
 * @uses none
 */

import { isIP } from 'node:net';
import type { Context } from 'hono';
import '#/config/env';

// When set (e.g. x-real-ip on Railway, fly-client-ip on Fly, cf-connecting-ip on Cloudflare),
// the edge sets a single peer address in this header; never fall back to a forwarded chain.
export const clientIpHeader = (): string | undefined => process.env.CLIENT_IP_HEADER;

const trustedProxyHops = (): number => process.env.TRUSTED_PROXY_HOPS ?? 1;

// A client owns its whole IPv6 /64, so keying on the /128 lets it rotate identities for free.
const toBucketAddress = (ip: string): string => {
  if (!ip.includes(':')) return ip;
  const mappedIpv4 = ip.match(/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/i)?.[1];
  if (mappedIpv4) return mappedIpv4;
  const head = ip.split('%')[0] ?? ip;

  let hextets: string[];
  if (head.includes('::')) {
    const [left, right = ''] = head.split('::');
    const leftParts = left ? left.split(':') : [];
    const rightParts = right ? right.split(':') : [];
    const zeros = Array(Math.max(0, 8 - leftParts.length - rightParts.length)).fill('0');
    hextets = [...leftParts, ...zeros, ...rightParts];
  } else {
    hextets = head.split(':');
  }

  return hextets
    .slice(0, 4)
    .map((hextet) => hextet || '0')
    .join(':');
};

const headerHops = (c: Context, name: string): string[] | undefined =>
  c.req
    .header(name)
    ?.split(',')
    .map((hop) => hop.trim())
    .filter(Boolean);

// x-forwarded-for[0] is client-supplied: trusting it lets any caller mint a fresh identity per request and bypass IP-keyed limits.
export const trustedClientAddress = (c: Context): string | null => {
  const header = clientIpHeader();
  if (header) {
    const hops = headerHops(c, header);
    const address = hops?.length === 1 ? hops[0] : undefined;
    return address && isIP(address) ? address : null;
  }

  const hops = headerHops(c, 'x-forwarded-for');
  if (hops?.length) {
    const trusted =
      hops.length >= trustedProxyHops() ? hops[hops.length - trustedProxyHops()] : undefined;
    return trusted && isIP(trusted) ? trusted : null;
  }
  const fallback = c.req.header('x-real-ip')?.trim();
  return fallback && isIP(fallback) ? fallback : null;
};

export const clientRateLimitBucketAddress = (c: Context): string => {
  const address = trustedClientAddress(c);
  return address ? toBucketAddress(address) : 'unknown';
};
