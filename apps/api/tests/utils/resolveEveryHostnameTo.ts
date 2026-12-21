import { spyOn } from 'bun:test';
import dns from 'node:dns/promises';
import { isIP } from 'node:net';

export const resolveEveryHostnameTo = (...addresses: string[]) =>
  spyOn(dns, 'lookup').mockImplementation((async () =>
    addresses.map((address) => ({
      address,
      family: isIP(address),
    }))) as unknown as typeof dns.lookup);
