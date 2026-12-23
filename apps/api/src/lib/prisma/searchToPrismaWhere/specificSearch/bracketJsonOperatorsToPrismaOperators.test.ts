import { describe, expect, it } from 'bun:test';
import { Prisma } from '@template/db';
import { bracketJsonOperatorsToPrismaOperators } from '#/lib/prisma/searchToPrismaWhere/specificSearch/bracketJsonOperatorsToPrismaOperators';

describe('bracketJsonOperatorsToPrismaOperators (Postgres)', () => {
  it('passes value operators through', () => {
    expect(bracketJsonOperatorsToPrismaOperators({ string_contains: 'x' }, 'meta')).toEqual({
      string_contains: 'x',
    });
    expect(bracketJsonOperatorsToPrismaOperators({ equals: 'a', not: 'b' }, 'meta')).toEqual({
      equals: 'a',
      not: 'b',
    });
  });

  it('normalizes path: dotted string → key array', () => {
    expect(
      bracketJsonOperatorsToPrismaOperators({ path: 'a.b', string_contains: 'x' }, 'meta'),
    ).toEqual({
      path: ['a', 'b'],
      string_contains: 'x',
    });
  });

  it('keeps an array path as-is', () => {
    expect(
      bracketJsonOperatorsToPrismaOperators({ path: ['a', 'b'], equals: 'x' }, 'meta'),
    ).toEqual({
      path: ['a', 'b'],
      equals: 'x',
    });
  });

  it('rejects an unknown json operator', () => {
    expect(() => bracketJsonOperatorsToPrismaOperators({ gt: 'x' }, 'meta')).toThrow();
  });

  it('maps a null value to AnyNull (matches db-NULL and json-null)', () => {
    expect(bracketJsonOperatorsToPrismaOperators({ equals: null }, 'meta')).toEqual({
      equals: Prisma.AnyNull,
    });
    expect(bracketJsonOperatorsToPrismaOperators({ not: null }, 'meta')).toEqual({
      not: Prisma.AnyNull,
    });
  });

  it('rejects null and non-strings on string_* pattern operators', () => {
    for (const op of ['string_contains', 'string_starts_with', 'string_ends_with'] as const) {
      expect(() => bracketJsonOperatorsToPrismaOperators({ [op]: null }, 'meta')).toThrow(
        /expects a string value/,
      );
      expect(() => bracketJsonOperatorsToPrismaOperators({ [op]: 123 }, 'meta')).toThrow(
        /expects a string value/,
      );
      expect(() => bracketJsonOperatorsToPrismaOperators({ [op]: true }, 'meta')).toThrow(
        /expects a string value/,
      );
    }
  });

  it('rejects path-only filters, non-string path elements, and non-scalar equals/not values', () => {
    expect(() => bracketJsonOperatorsToPrismaOperators({ path: ['a'] }, 'meta')).toThrow(
      /requires an operator alongside 'path'/,
    );
    expect(() =>
      bracketJsonOperatorsToPrismaOperators({ path: [null, 'a'], equals: 'x' }, 'meta'),
    ).toThrow(/must be a string or string\[\]/);
    expect(() =>
      bracketJsonOperatorsToPrismaOperators({ path: [1, 2], equals: 'x' }, 'meta'),
    ).toThrow(/must be a string or string\[\]/);
    expect(() =>
      bracketJsonOperatorsToPrismaOperators({ equals: { nested: 'x' } }, 'meta'),
    ).toThrow(/expects a scalar JSON value/);
  });
});
