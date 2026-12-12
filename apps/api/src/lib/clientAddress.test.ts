import { describe, expect, it } from 'bun:test';
import { withEnv } from '@template/shared/utils/envOverrides';
import type { Context } from 'hono';

import {
  clientRateLimitBucketAddress,
  railwayClientIpHeader,
  trustedClientAddress,
} from '#/lib/clientAddress';

const ctx = (headers: Record<string, string>): Context =>
  ({ req: { header: (name: string) => headers[name.toLowerCase()] } }) as unknown as Context;

describe('clientRateLimitBucketAddress', () => {
  it('takes the trusted rightmost forwarded hop, not the spoofable leftmost', () => {
    expect(
      clientRateLimitBucketAddress(ctx({ 'x-forwarded-for': 'evil-spoof, 203.0.113.7' })),
    ).toBe('203.0.113.7');
  });

  it('falls back to x-real-ip when there is no forwarded header', () => {
    expect(clientRateLimitBucketAddress(ctx({ 'x-real-ip': '198.51.100.9' }))).toBe('198.51.100.9');
  });

  it('buckets IPv6 to its /64 so a client cannot rotate addresses for free', () => {
    expect(
      clientRateLimitBucketAddress(ctx({ 'x-forwarded-for': '2001:db8:1234:5678:9abc:def0:1:2' })),
    ).toBe('2001:db8:1234:5678');
  });

  it('strips an IPv6 zone id before bucketing', () => {
    expect(clientRateLimitBucketAddress(ctx({ 'x-real-ip': 'fe80:0:0:0:1:2:3:4%eth0' }))).toBe(
      'fe80:0:0:0',
    );
  });

  it('buckets an IPv4-mapped IPv6 on its embedded IPv4, not a shared 0:0:0:0', () => {
    expect(clientRateLimitBucketAddress(ctx({ 'x-forwarded-for': '::ffff:203.0.113.7' }))).toBe(
      '203.0.113.7',
    );
    expect(clientRateLimitBucketAddress(ctx({ 'x-forwarded-for': '::ffff:198.51.100.9' }))).toBe(
      '198.51.100.9',
    );
  });

  it('trustedClientAddress keeps the full trusted address for the audit trail', () => {
    expect(
      trustedClientAddress(
        ctx({ 'x-forwarded-for': 'evil-spoof, 2001:db8:1234:5678:9abc:def0:1:2' }),
      ),
    ).toBe('2001:db8:1234:5678:9abc:def0:1:2');
    expect(trustedClientAddress(ctx({}))).toBeNull();
  });

  it('returns "unknown" when no address is present', () => {
    expect(clientRateLimitBucketAddress(ctx({}))).toBe('unknown');
  });
});

describe('Railway public ingress', () => {
  it('uses only the edge address for both the audit actor and the limit', async () => {
    await withEnv({ RAILWAY_PUBLIC_DOMAIN: 'example.up.railway.app' }, () => {
      expect(railwayClientIpHeader()).toBe('x-real-ip');
      const forwarded = { 'x-forwarded-for': '198.51.100.10' };
      for (const address of ['192.0.2.1', '192.0.2.2']) {
        const request = ctx({ ...forwarded, 'x-real-ip': address });
        expect(trustedClientAddress(request)).toBe(address);
        expect(clientRateLimitBucketAddress(request)).toBe(address);
      }
      for (const address of ['', 'invalid', '192.0.2.1, 192.0.2.2']) {
        const request = ctx({ ...forwarded, 'x-real-ip': address });
        expect(trustedClientAddress(request)).toBeNull();
        expect(clientRateLimitBucketAddress(request)).toBe('unknown');
      }
      expect(trustedClientAddress(ctx(forwarded))).toBeNull();
      expect(trustedClientAddress(ctx({ 'x-real-ip': '192.0.2.1, ' }))).toBe('192.0.2.1');
    });
  });
});
