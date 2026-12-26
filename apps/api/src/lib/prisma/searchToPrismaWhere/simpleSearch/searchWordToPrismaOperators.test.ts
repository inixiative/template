import { describe, expect, it } from 'bun:test';
import { searchWordToPrismaOperators } from '#/lib/prisma/searchToPrismaWhere/simpleSearch/searchWordToPrismaOperators';
import { enumField, relationField, scalarField } from '#tests/utils/modelFields';

describe('searchWordToPrismaOperators', () => {
  it('String scalar → case-insensitive contains', () => {
    expect(searchWordToPrismaOperators(scalarField('String'), 'foo')).toEqual({
      contains: 'foo',
      mode: 'insensitive',
    });
  });

  it('String[] → has (exact element)', () => {
    expect(searchWordToPrismaOperators(scalarField('String', true), 'foo')).toEqual({
      has: 'foo',
    });
  });

  it('Json → string_contains', () => {
    expect(searchWordToPrismaOperators(scalarField('Json'), 'foo')).toEqual({
      string_contains: 'foo',
    });
  });

  it('an id → undefined (skipped)', () => {
    expect(
      searchWordToPrismaOperators({ ...scalarField('String'), isId: true }, 'foo'),
    ).toBeUndefined();
  });

  it('non-text scalars and relations → undefined (skipped)', () => {
    expect(searchWordToPrismaOperators(scalarField('Int'), 'foo')).toBeUndefined();
    expect(searchWordToPrismaOperators(scalarField('DateTime'), 'foo')).toBeUndefined();
    expect(searchWordToPrismaOperators(enumField('Role', []), 'foo')).toBeUndefined();
    expect(searchWordToPrismaOperators(relationField('User'), 'foo')).toBeUndefined();
  });
});
