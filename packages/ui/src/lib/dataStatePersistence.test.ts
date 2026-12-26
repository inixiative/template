import { describe, expect, it } from 'bun:test';
import { parseOrderByStrings } from '@template/shared/utils/orderBy';
import { buildFilterQuery } from '@template/ui/lib/buildFilterQuery';
import {
  currentUrlWithListStateParams,
  listPageStateFromUrl,
} from '@template/ui/lib/dataStatePersistence';

describe('listPageStateFromUrl — page/pageSize hardening', () => {
  it('parses valid positive integers', () => {
    expect(listPageStateFromUrl('?page=3&pageSize=50')).toEqual({ page: 3, pageSize: 50 });
  });

  it('ignores non-numeric page/pageSize (NaN)', () => {
    expect(listPageStateFromUrl('?page=abc&pageSize=xyz')).toEqual({});
  });

  it('ignores zero and negative page/pageSize', () => {
    expect(listPageStateFromUrl('?page=0&pageSize=-5')).toEqual({});
  });

  it('carries search and valid orderBy through, dropping malformed orderBy entries', () => {
    expect(listPageStateFromUrl('?search=hi&orderBy=name:asc')).toEqual({
      search: 'hi',
      orderBy: ['name:asc'],
    });
    expect(listPageStateFromUrl('?orderBy=bogus&orderBy=age:sideways')).toEqual({});
  });
});

describe('parseOrderByStrings — wire validation', () => {
  it('keeps explicit asc and desc and normalizes case', () => {
    expect(parseOrderByStrings(['name:desc', 'organizationUser.role:ASC'])).toEqual([
      { field: 'name', direction: 'desc' },
      { field: 'organizationUser.role', direction: 'asc' },
    ]);
  });

  it('drops malformed entries with missing or invalid directions', () => {
    expect(parseOrderByStrings(['name', 'age:sideways', 'createdAt:desc'])).toEqual([
      { field: 'createdAt', direction: 'desc' },
    ]);
  });
});

// --- currentUrlWithListStateParams ---

describe('currentUrlWithListStateParams', () => {
  it('empty search is omitted', () => {
    const url = currentUrlWithListStateParams({ search: '' });
    expect(url).not.toContain('search=');
  });

  it('empty state produces clean URL', () => {
    const url = currentUrlWithListStateParams({});
    expect(url).not.toContain('page=');
    expect(url).not.toContain('search=');
    expect(url).not.toContain('orderBy=');
  });
});

// --- listPageStateFromUrl (pass search string directly) ---

describe('listPageStateFromUrl', () => {
  it('returns empty for no params', () => {
    expect(listPageStateFromUrl('')).toEqual({});
  });

  it('ignores unrelated params', () => {
    const state = listPageStateFromUrl('?org=abc&page=2');
    expect(state.page).toBe(2);
    expect(state).not.toHaveProperty('org');
  });
});

// --- Round-trip ---

describe('URL round-trip', () => {
  it('full state round-trips', () => {
    const original = {
      page: 5,
      pageSize: 100,
      search: 'hello world',
      orderBy: ['createdAt:desc', 'name:asc'],
    };
    const url = currentUrlWithListStateParams(original);
    // Extract search string from the URL
    const searchString = url.includes('?') ? url.slice(url.indexOf('?')) : '';
    const restored = listPageStateFromUrl(searchString);
    expect(restored).toEqual(original);
  });

  it('special chars round-trip', () => {
    const original = { search: 'foo & bar = baz' };
    const url = currentUrlWithListStateParams(original);
    const searchString = url.includes('?') ? url.slice(url.indexOf('?')) : '';
    expect(listPageStateFromUrl(searchString).search).toBe('foo & bar = baz');
  });

  it('page 1 omitted but defaults back to undefined', () => {
    const url = currentUrlWithListStateParams({ page: 1, pageSize: 20 });
    const searchString = url.includes('?') ? url.slice(url.indexOf('?')) : '';
    const restored = listPageStateFromUrl(searchString);
    expect(restored.page).toBeUndefined(); // page 1 not in URL
    expect(restored.pageSize).toBe(20);
  });
});

// --- parseOrderByStrings ---

describe('parseOrderByStrings', () => {
  it('handles empty', () => {
    expect(parseOrderByStrings([])).toEqual([]);
  });
});

// --- Full hydration chain ---

describe('hydration chain: URL → filters → query', () => {
  it('shared URL hydrates into correct server query', () => {
    const persisted = listPageStateFromUrl(
      '?page=3&pageSize=50&search=acme&orderBy=createdAt:desc',
    );
    const orderByObjects = parseOrderByStrings(persisted.orderBy!);
    const filterQuery = buildFilterQuery(persisted.search!, ['name', 'email'], {}, orderByObjects);
    const query: Record<string, unknown> = {
      ...filterQuery,
      page: persisted.page,
      pageSize: persisted.pageSize,
    };

    expect(query).toEqual({
      search: 'acme',
      orderBy: ['createdAt:desc'],
      page: 3,
      pageSize: 50,
    });
  });
});
