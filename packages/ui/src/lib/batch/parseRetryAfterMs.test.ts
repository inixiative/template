import { describe, expect, it } from 'bun:test';
import { parseRetryAfterMs } from '@template/ui/lib/batch/parseRetryAfterMs';

describe('parseRetryAfterMs', () => {
  it('parses delta-seconds, HTTP dates, and falls back to 1000ms', () => {
    expect(parseRetryAfterMs('0')).toBe(0);
    expect(parseRetryAfterMs('2')).toBe(2_000);
    expect(parseRetryAfterMs('1.5')).toBe(1_500);
    expect(parseRetryAfterMs(null)).toBe(1_000);
    expect(parseRetryAfterMs('not-a-date')).toBe(1_000);
    const future = new Date(Date.now() + 5_000).toUTCString();
    expect(parseRetryAfterMs(future)).toBeGreaterThan(0);
    expect(parseRetryAfterMs(future)).toBeLessThanOrEqual(5_500);
  });

  it('falls back to 1000ms on negative, signed, non-finite, or setTimeout-overflow values', () => {
    expect(parseRetryAfterMs('-5')).toBe(1_000);
    expect(parseRetryAfterMs('-1')).toBe(1_000);
    expect(parseRetryAfterMs('+5')).toBe(1_000);
    expect(parseRetryAfterMs('9'.repeat(310))).toBe(1_000);
    expect(parseRetryAfterMs('2147484')).toBe(1_000);
    expect(parseRetryAfterMs('2099-01-01')).toBe(1_000);
  });
});
