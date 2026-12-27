import { describe, expect, it } from 'bun:test';
import {
  formatOrderByItem,
  formatOrderByItems,
  ORDER_BY_ITEM_PATTERN,
  parseOrderByString,
  parseOrderByStrings,
} from '@template/shared/orderBy';

describe('orderBy wire codec', () => {
  it('parses valid root and dotted field:direction entries and normalizes direction case', () => {
    expect(parseOrderByString('name:asc')).toEqual({ field: 'name', direction: 'asc' });
    expect(parseOrderByString('createdAt:DESC')).toEqual({
      field: 'createdAt',
      direction: 'desc',
    });
    expect(parseOrderByString('organizationUser.role:Asc')).toEqual({
      field: 'organizationUser.role',
      direction: 'asc',
    });
    expect(parseOrderByString('organization._count:desc')).toEqual({
      field: 'organization._count',
      direction: 'desc',
    });
  });

  it('rejects missing directions, invalid directions, degenerate paths, and snake_case', () => {
    for (const bad of [
      '',
      'name',
      ':asc',
      'name:',
      'name:sideways',
      'name:asc:desc',
      '.name:asc',
      'name.:asc',
      'a..b:asc',
      'user name:asc',
      'created_at:desc',
      'user.first_name:asc',
      'a.b.c.d.e.f:asc',
    ]) {
      expect(ORDER_BY_ITEM_PATTERN.test(bad)).toBe(false);
      expect(parseOrderByString(bad)).toBeUndefined();
    }
  });

  it('parseOrderByStrings drops malformed entries and preserves order', () => {
    expect(
      parseOrderByStrings([
        'name:desc',
        'bogus',
        'age:sideways',
        'user.email:ASC',
        'created_at:desc',
      ]),
    ).toEqual([
      { field: 'name', direction: 'desc' },
      { field: 'user.email', direction: 'asc' },
    ]);
    expect(parseOrderByStrings([])).toEqual([]);
  });

  it('formats items back into canonical lowercase wire strings', () => {
    expect(formatOrderByItem({ field: 'name', direction: 'asc' })).toBe('name:asc');
    expect(
      formatOrderByItems([
        { field: 'name', direction: 'asc' },
        { field: 'id', direction: 'desc' },
      ]),
    ).toEqual(['name:asc', 'id:desc']);
  });
});
