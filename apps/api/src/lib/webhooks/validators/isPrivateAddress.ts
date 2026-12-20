/**
 * @atlas
 * @kind validator
 * @partOf feature:webhooks
 */
import { isIP } from 'node:net';

const isPrivateIPv4 = (ip: string): boolean => {
  const [a, b, c] = ip.split('.').map(Number);
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0 && c === 0) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  return a >= 224;
};

const parseIPv6Hextets = (raw: string): number[] | null => {
  const noZone = raw.toLowerCase().split('%')[0] ?? '';
  const doubleColon = noZone.split('::');
  if (doubleColon.length > 2) return null;

  const expand = (part: string): number[] | null => {
    if (!part) return [];
    const tokens = part.split(':');
    const out: number[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]!;
      if (token.includes('.')) {
        if (i !== tokens.length - 1 || isIP(token) !== 4) return null;
        const octets = token.split('.').map(Number);
        out.push(((octets[0]! << 8) | octets[1]!) >>> 0, ((octets[2]! << 8) | octets[3]!) >>> 0);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(token)) return null;
        out.push(Number.parseInt(token, 16));
      }
    }
    return out;
  };

  const head = expand(doubleColon[0] ?? '');
  const tail = doubleColon.length === 2 ? expand(doubleColon[1] ?? '') : [];
  if (!head || !tail) return null;

  if (doubleColon.length === 1) return head.length === 8 ? head : null;
  const missing = 8 - (head.length + tail.length);
  if (missing < 1) return null;
  return [...head, ...Array<number>(missing).fill(0), ...tail];
};

const ipv4FromHextets = (high: number, low: number): string =>
  `${high >> 8}.${high & 0xff}.${low >> 8}.${low & 0xff}`;

const isPrivateIPv6 = (ip: string): boolean => {
  const h = parseIPv6Hextets(ip);
  if (!h) return true;
  const [h0, h1, h2, h3, h4, h5, h6, h7] = h as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const zeroPrefix5 = h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0;
  // ::/96 (unspecified ::, loopback ::1, and deprecated IPv4-compatible ::w.x.y.z)
  if (zeroPrefix5 && h5 === 0) return true;
  // ::ffff:0:0/96 (IPv4-mapped)
  if (zeroPrefix5 && h5 === 0xffff) return isPrivateIPv4(ipv4FromHextets(h6, h7));
  // ::ffff:0:0:0/96 (SIIT IPv4-translated)
  if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0xffff && h5 === 0) return true;
  // 64:ff9b::/96 and 64:ff9b:1::/48 (NAT64)
  if (
    h0 === 0x0064 &&
    h1 === 0xff9b &&
    ((h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0) || h2 === 1)
  )
    return true;
  // 100::/64 (discard-only)
  if (h0 === 0x0100 && h1 === 0 && h2 === 0 && h3 === 0) return true;
  // 2001::/32 (Teredo), 2001:2::/48, 2001:10::/28, 2001:20::/28, 2001:db8::/32
  if (
    h0 === 0x2001 &&
    (h1 === 0 ||
      (h1 === 0x0002 && h2 === 0) ||
      (h1 & 0xfff0) === 0x0010 ||
      (h1 & 0xfff0) === 0x0020 ||
      h1 === 0x0db8)
  )
    return true;
  // 2002::/16 (6to4)
  if (h0 === 0x2002) return true;
  // fc00::/7 (ULA), fe80::/10 (link-local), fec0::/10 (deprecated site-local), ff00::/8 (multicast)
  return (
    (h0 & 0xfe00) === 0xfc00 ||
    (h0 & 0xffc0) === 0xfe80 ||
    (h0 & 0xffc0) === 0xfec0 ||
    (h0 & 0xff00) === 0xff00
  );
};

export const isPrivateAddress = (ip: string): boolean => {
  const version = isIP(ip);
  if (version === 4) return isPrivateIPv4(ip);
  if (version === 6) return isPrivateIPv6(ip);
  return false;
};
