import { describe, expect, it } from 'bun:test';
import { Prisma } from '@template/db';
import { jsonFieldOperatorsToPrismaFilter } from '#/lib/prisma/searchToPrismaWhere/jsonFieldOperatorsToPrismaFilter';

describe('jsonFieldOperatorsToPrismaFilter (Postgres)', () => {
  it('passes value operators through', () => {
    expect(jsonFieldOperatorsToPrismaFilter({ string_contains: 'x' }, 'meta')).toEqual({
      string_contains: 'x',
    });
    expect(jsonFieldOperatorsToPrismaFilter({ equals: 'a', not: 'b' }, 'meta')).toEqual({
      equals: 'a',
      not: 'b',
    });
  });

  it('normalizes path: dotted string → key array', () => {
    expect(jsonFieldOperatorsToPrismaFilter({ path: 'a.b', string_contains: 'x' }, 'meta')).toEqual(
      {
        path: ['a', 'b'],
        string_contains: 'x',
      },
    );
  });

  it('keeps an array path as-is', () => {
    expect(jsonFieldOperatorsToPrismaFilter({ path: ['a', 'b'], equals: 'x' }, 'meta')).toEqual({
      path: ['a', 'b'],
      equals: 'x',
    });
  });

  it('rejects an unknown json operator', () => {
    expect(() => jsonFieldOperatorsToPrismaFilter({ gt: 'x' }, 'meta')).toThrow();
  });

  it('maps a null value to AnyNull (matches db-NULL and json-null)', () => {
    expect(jsonFieldOperatorsToPrismaFilter({ equals: null }, 'meta')).toEqual({
      equals: Prisma.AnyNull,
    });
    expect(jsonFieldOperatorsToPrismaFilter({ not: null }, 'meta')).toEqual({
      not: Prisma.AnyNull,
    });
  });

  it('rejects null and non-strings on string_* pattern operators', () => {
    for (const op of ['string_contains', 'string_starts_with', 'string_ends_with'] as const) {
      expect(() => jsonFieldOperatorsToPrismaFilter({ [op]: null }, 'meta')).toThrow(
        /expects a string value/,
      );
      expect(() => jsonFieldOperatorsToPrismaFilter({ [op]: 123 }, 'meta')).toThrow(
        /expects a string value/,
      );
      expect(() => jsonFieldOperatorsToPrismaFilter({ [op]: true }, 'meta')).toThrow(
        /expects a string value/,
      );
    }
  });

  it('rejects path-only filters, non-string path elements, and non-scalar equals/not values', () => {
    expect(() => jsonFieldOperatorsToPrismaFilter({ path: ['a'] }, 'meta')).toThrow(
      /requires an operator alongside 'path'/,
    );
    expect(() =>
      jsonFieldOperatorsToPrismaFilter({ path: [null, 'a'], equals: 'x' }, 'meta'),
    ).toThrow(/must be a string or string\[\]/);
    expect(() => jsonFieldOperatorsToPrismaFilter({ path: [1, 2], equals: 'x' }, 'meta')).toThrow(
      /must be a string or string\[\]/,
    );
    expect(() => jsonFieldOperatorsToPrismaFilter({ equals: { nested: 'x' } }, 'meta')).toThrow(
      /expects a scalar JSON value/,
    );
  });
});
