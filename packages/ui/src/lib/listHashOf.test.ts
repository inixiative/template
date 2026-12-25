/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { expect, it } from 'bun:test';
import { organizationReadManyUsersQueryKey } from '@template/sdk';
import { listHashOf } from '@template/ui/lib/listHashOf';

const list = (id: string, query?: Record<string, unknown>) =>
  listHashOf(organizationReadManyUsersQueryKey({ path: { id }, query }));

it('every page of a list is the same list; another owner or filter is not', () => {
  expect(list('a', { page: 2, pageSize: 20 })).toBe(list('a'));
  expect(list('a', { search: 'x', page: 2 })).toBe(list('a', { search: 'x' }));
  expect(list('a', { search: 'x' })).not.toBe(list('a'));
  expect(list('b')).not.toBe(list('a'));
});

it('a key that is not a request keeps its own identity', () => {
  expect(listHashOf([])).not.toBe(listHashOf([null]));
  expect(listHashOf([1])).not.toBe(listHashOf([2]));
  expect(listHashOf(['session', 1])).not.toBe(listHashOf(['session', 2]));
});
