import { describe, expect, it } from 'bun:test';
import {
  formatOrderByItem,
  formatOrderByItems,
  ORDER_BY_ITEM_PATTERN,
  parseOrderByString,
  parseOrderByStrings,
} from '@template/shared/utils/orderBy';

describe('orderBy wire codec', () => {
  it('parses valid root and dotted relation entries and normalizes direction case', () => {
    expect(parseOrderByString('name:asc')).toEqual({ field: 'name', direction: 'asc' });
    expect(parseOrderByString('user.email:DESC')).toEqual({
      field: 'user.email',
      direction: 'desc',
    });
    expect(parseOrderByString('created_at:Asc')).toEqual({
      field: 'created_at',
      direction: 'asc',
    });
  });

  it('returns undefined for malformed entries', () => {
    expect(parseOrderByString('')).toBeUndefined();
    expect(parseOrderByString('name')).toBeUndefined();
    expect(parseOrderByString('name:sideways')).toBeUndefined();
    expect(parseOrderByString(':asc')).toBeUndefined();
    expect(parseOrderByString('name:asc:extra')).toBeUndefined();
    expect(parseOrderByString('bad field:asc')).toBeUndefined();
    expect(parseOrderByString('.:asc')).toBeUndefined();
    expect(parseOrderByString('.name:asc')).toBeUndefined();
    expect(parseOrderByString('name.:asc')).toBeUndefined();
    expect(parseOrderByString('a..b:asc')).toBeUndefined();
  });

  it('drops malformed entries when parsing a list', () => {
    expect(parseOrderByStrings(['name:desc', 'bogus', 'age:sideways', 'user.name:ASC'])).toEqual([
      { field: 'name', direction: 'desc' },
      { field: 'user.name', direction: 'asc' },
    ]);
    expect(parseOrderByStrings([])).toEqual([]);
  });

  it('formats items back to wire strings that match ORDER_BY_ITEM_PATTERN', () => {
    expect(formatOrderByItem({ field: 'createdAt', direction: 'desc' })).toBe('createdAt:desc');
    const formatted = formatOrderByItems([
      { field: 'name', direction: 'asc' },
      { field: 'user.email', direction: 'desc' },
    ]);
    expect(formatted).toEqual(['name:asc', 'user.email:desc']);
    expect(formatted.every((item) => ORDER_BY_ITEM_PATTERN.test(item))).toBe(true);
  });
});
