import { describe, expect, it } from 'bun:test';
import { Prisma } from '@template/db';
import { buildJsonWhere } from '#/lib/prisma/searchWhere/jsonFilter';

describe('buildJsonWhere (Postgres)', () => {
  it('passes value operators through', () => {
    expect(buildJsonWhere({ string_contains: 'x' }, 'meta')).toEqual({ string_contains: 'x' });
    expect(buildJsonWhere({ equals: 'a', not: 'b' }, 'meta')).toEqual({ equals: 'a', not: 'b' });
  });

  it('normalizes path: dotted string → key array', () => {
    expect(buildJsonWhere({ path: 'a.b', string_contains: 'x' }, 'meta')).toEqual({
      path: ['a', 'b'],
      string_contains: 'x',
    });
  });

  it('keeps an array path as-is', () => {
    expect(buildJsonWhere({ path: ['a', 'b'], equals: 'x' }, 'meta')).toEqual({
      path: ['a', 'b'],
      equals: 'x',
    });
  });

  it('rejects an unknown json operator', () => {
    expect(() => buildJsonWhere({ gt: 'x' }, 'meta')).toThrow();
  });

  it('maps a null value to AnyNull (matches db-NULL and json-null)', () => {
    expect(buildJsonWhere({ equals: null }, 'meta')).toEqual({ equals: Prisma.AnyNull });
    expect(buildJsonWhere({ not: null }, 'meta')).toEqual({ not: Prisma.AnyNull });
  });

  it('rejects null and non-strings on string_* pattern operators', () => {
    for (const op of ['string_contains', 'string_starts_with', 'string_ends_with'] as const) {
      expect(() => buildJsonWhere({ [op]: null }, 'meta')).toThrow(/expects a string value/);
      expect(() => buildJsonWhere({ [op]: 123 }, 'meta')).toThrow(/expects a string value/);
      expect(() => buildJsonWhere({ [op]: true }, 'meta')).toThrow(/expects a string value/);
    }
  });

  it('rejects path-only filters, non-string path elements, and non-scalar equals/not values', () => {
    expect(() => buildJsonWhere({ path: ['a'] }, 'meta')).toThrow(
      /requires an operator alongside 'path'/,
    );
    expect(() => buildJsonWhere({ path: [null, 'a'], equals: 'x' }, 'meta')).toThrow(
      /must be a string or string\[\]/,
    );
    expect(() => buildJsonWhere({ path: [1, 2], equals: 'x' }, 'meta')).toThrow(
      /must be a string or string\[\]/,
    );
    expect(() => buildJsonWhere({ equals: { nested: 'x' } }, 'meta')).toThrow(
      /expects a scalar JSON value/,
    );
  });
});
