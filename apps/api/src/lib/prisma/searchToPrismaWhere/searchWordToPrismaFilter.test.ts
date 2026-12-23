import { describe, expect, it } from 'bun:test';
import { searchWordToPrismaFilter } from '#/lib/prisma/searchToPrismaWhere/searchWordToPrismaFilter';
import { enumField, relationField, scalarField } from '#tests/utils/modelFields';

describe('searchWordToPrismaFilter', () => {
  it('String scalar → case-insensitive contains', () => {
    expect(searchWordToPrismaFilter(scalarField('String'), 'foo')).toEqual({
      contains: 'foo',
      mode: 'insensitive',
    });
  });

  it('String[] → has (exact element)', () => {
    expect(searchWordToPrismaFilter(scalarField('String', true), 'foo')).toEqual({
      has: 'foo',
    });
  });

  it('Json → string_contains', () => {
    expect(searchWordToPrismaFilter(scalarField('Json'), 'foo')).toEqual({
      string_contains: 'foo',
    });
  });

  it('non-text scalars and relations → undefined (skipped)', () => {
    expect(searchWordToPrismaFilter(scalarField('Int'), 'foo')).toBeUndefined();
    expect(searchWordToPrismaFilter(scalarField('DateTime'), 'foo')).toBeUndefined();
    expect(searchWordToPrismaFilter(enumField('Role', []), 'foo')).toBeUndefined();
    expect(searchWordToPrismaFilter(relationField('User'), 'foo')).toBeUndefined();
  });
});
