import { describe, expect, it } from 'bun:test';
import { z } from '@hono/zod-openapi';
import { expiryInputSchema, MAX_EXPIRY_RELATIVE_MS } from '#/lib/routeTemplates/expiryInputSchema';

describe('expiryInputSchema', () => {
  it('parses ISO 8601 timestamps with Z or timezone offset, including past dates for untouched edits', () => {
    const utc = '2027-06-15T12:30:00.000Z';
    const offset = '2027-06-15T08:30:00-04:00';
    const past = '2020-01-01T00:00:00.000Z';

    expect(expiryInputSchema.parse(utc)).toEqual(new Date(utc));
    expect(expiryInputSchema.parse(offset)).toEqual(new Date(offset));
    expect(expiryInputSchema.parse(past)).toEqual(new Date(past));
  });

  it('resolves { relativeMs } against server Date.now()', () => {
    const duration = 7 * 86_400_000;
    const before = Date.now();
    const parsed = expiryInputSchema.parse({ relativeMs: duration });
    const after = Date.now();

    expect(parsed).toBeInstanceOf(Date);
    expect(parsed?.getTime()).toBeGreaterThanOrEqual(before + duration);
    expect(parsed?.getTime()).toBeLessThanOrEqual(after + duration);
  });

  it('treats null as never expires and allows undefined when optional', () => {
    expect(expiryInputSchema.parse(null)).toBeNull();
    expect(expiryInputSchema.optional().parse(undefined)).toBeUndefined();
  });

  it('rejects invalid timestamps, non-positive or non-integer relativeMs, overflow, and extra keys', () => {
    expect(expiryInputSchema.safeParse('not-a-date').success).toBe(false);
    expect(expiryInputSchema.safeParse('2027-01-01').success).toBe(false);
    expect(expiryInputSchema.safeParse(0).success).toBe(false);
    expect(expiryInputSchema.safeParse({ relativeMs: 0 }).success).toBe(false);
    expect(expiryInputSchema.safeParse({ relativeMs: -1000 }).success).toBe(false);
    expect(expiryInputSchema.safeParse({ relativeMs: 1.5 }).success).toBe(false);
    expect(expiryInputSchema.safeParse({ relativeMs: MAX_EXPIRY_RELATIVE_MS + 1 }).success).toBe(
      false,
    );
    expect(expiryInputSchema.safeParse({ relativeMs: 1000, extra: true }).success).toBe(false);
  });

  it('emits an input JSON Schema union of ISO date-time string, relativeMs object, and null', () => {
    const schema = z.toJSONSchema(expiryInputSchema, { io: 'input' }) as {
      anyOf?: Array<Record<string, unknown>>;
    };
    expect(schema.anyOf).toEqual([
      expect.objectContaining({ type: 'string', format: 'date-time' }),
      expect.objectContaining({
        type: 'object',
        required: ['relativeMs'],
        additionalProperties: false,
      }),
      { type: 'null' },
    ]);
  });
});
