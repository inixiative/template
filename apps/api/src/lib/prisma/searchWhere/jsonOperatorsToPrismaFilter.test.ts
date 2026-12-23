import { describe, expect, it } from 'bun:test';
import { Prisma } from '@template/db';
import { jsonOperatorsToPrismaFilter } from '#/lib/prisma/searchWhere/jsonOperatorsToPrismaFilter';

describe('jsonOperatorsToPrismaFilter (Postgres)', () => {
  it('passes value operators through', () => {
    expect(jsonOperatorsToPrismaFilter({ string_contains: 'x' }, 'meta')).toEqual({
      string_contains: 'x',
    });
    expect(jsonOperatorsToPrismaFilter({ equals: 'a', not: 'b' }, 'meta')).toEqual({
      equals: 'a',
      not: 'b',
    });
  });

  it('normalizes path: dotted string → key array', () => {
    expect(jsonOperatorsToPrismaFilter({ path: 'a.b', string_contains: 'x' }, 'meta')).toEqual({
      path: ['a', 'b'],
      string_contains: 'x',
    });
  });

  it('keeps an array path as-is', () => {
    expect(jsonOperatorsToPrismaFilter({ path: ['a', 'b'], equals: 'x' }, 'meta')).toEqual({
      path: ['a', 'b'],
      equals: 'x',
    });
  });

  it('rejects an unknown json operator', () => {
    expect(() => jsonOperatorsToPrismaFilter({ gt: 'x' }, 'meta')).toThrow();
  });

  it('maps a null value to AnyNull (matches db-NULL and json-null)', () => {
    expect(jsonOperatorsToPrismaFilter({ equals: null }, 'meta')).toEqual({
      equals: Prisma.AnyNull,
    });
    expect(jsonOperatorsToPrismaFilter({ not: null }, 'meta')).toEqual({ not: Prisma.AnyNull });
  });

  it('rejects null and non-strings on string_* pattern operators', () => {
    for (const op of ['string_contains', 'string_starts_with', 'string_ends_with'] as const) {
      expect(() => jsonOperatorsToPrismaFilter({ [op]: null }, 'meta')).toThrow(
        /expects a string value/,
      );
      expect(() => jsonOperatorsToPrismaFilter({ [op]: 123 }, 'meta')).toThrow(
        /expects a string value/,
      );
      expect(() => jsonOperatorsToPrismaFilter({ [op]: true }, 'meta')).toThrow(
        /expects a string value/,
      );
    }
  });

  it('rejects path-only filters, non-string path elements, and non-scalar equals/not values', () => {
    expect(() => jsonOperatorsToPrismaFilter({ path: ['a'] }, 'meta')).toThrow(
      /requires an operator alongside 'path'/,
    );
    expect(() => jsonOperatorsToPrismaFilter({ path: [null, 'a'], equals: 'x' }, 'meta')).toThrow(
      /must be a string or string\[\]/,
    );
    expect(() => jsonOperatorsToPrismaFilter({ path: [1, 2], equals: 'x' }, 'meta')).toThrow(
      /must be a string or string\[\]/,
    );
    expect(() => jsonOperatorsToPrismaFilter({ equals: { nested: 'x' } }, 'meta')).toThrow(
      /expects a scalar JSON value/,
    );
  });
});
