import { describe, expect, it } from 'bun:test';
import { withEnv } from '@template/shared/utils/envOverrides';
import type { Context } from 'hono';

import {
  clientIpHeader,
  clientRateLimitBucketAddress,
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

describe('configured edge proxy', () => {
  it('uses only CLIENT_IP_HEADER for audit and rate limits across providers', async () => {
    for (const [configured, expected] of [
      ['X-Real-IP', 'x-real-ip'],
      ['fly-client-ip', 'fly-client-ip'],
      ['CF-Connecting-IP', 'cf-connecting-ip'],
    ] as const) {
      await withEnv({ CLIENT_IP_HEADER: configured }, () => {
        expect(clientIpHeader()).toBe(expected);
        const forwarded = { 'x-forwarded-for': '198.51.100.10' };
        for (const address of ['192.0.2.1', '192.0.2.2']) {
          const request = ctx({ ...forwarded, [expected]: address });
          expect(trustedClientAddress(request)).toBe(address);
          expect(clientRateLimitBucketAddress(request)).toBe(address);
        }
        for (const address of ['', 'invalid', '192.0.2.1, 192.0.2.2']) {
          const request = ctx({ ...forwarded, [expected]: address });
          expect(trustedClientAddress(request)).toBeNull();
          expect(clientRateLimitBucketAddress(request)).toBe('unknown');
        }
        expect(trustedClientAddress(ctx(forwarded))).toBeNull();
        expect(trustedClientAddress(ctx({ [expected]: '192.0.2.1, ' }))).toBe('192.0.2.1');
      });
    }
  });

  it('respects TRUSTED_PROXY_HOPS on x-forwarded-for chains when CLIENT_IP_HEADER is unset', async () => {
    await withEnv({ CLIENT_IP_HEADER: '', TRUSTED_PROXY_HOPS: '2' }, () => {
      expect(clientIpHeader()).toBeUndefined();
      const request = ctx({ 'x-forwarded-for': 'evil-spoof, 203.0.113.7, 198.51.100.2' });
      expect(trustedClientAddress(request)).toBe('203.0.113.7');
      expect(clientRateLimitBucketAddress(request)).toBe('203.0.113.7');
      expect(trustedClientAddress(ctx({ 'x-forwarded-for': 'not-an-ip' }))).toBeNull();
      // Under-length chain fails closed instead of clamping to hops[0] or falling through to x-real-ip.
      expect(
        trustedClientAddress(ctx({ 'x-forwarded-for': '198.51.100.2', 'x-real-ip': '192.0.2.9' })),
      ).toBeNull();
    });
  });

  it('ignores invalid CLIENT_IP_HEADER values such as x-forwarded-for or malformed header names', async () => {
    for (const invalid of ['x-forwarded-for', 'x-real-ip # Railway', 'bad header']) {
      await withEnv({ CLIENT_IP_HEADER: invalid }, () => {
        expect(clientIpHeader()).toBeUndefined();
      });
    }
  });
});
