/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { expect, test } from 'bun:test';
import { paginatedBody } from '@template/ui/test/paginatedBody';

test('an empty list has no pages', () => {
  expect(paginatedBody([], { pageSize: 20 })).toEqual({
    data: [],
    pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
  });
});

test('a partial page keeps the rows it was given and counts the full list', () => {
  const data = [{ id: 'last' }];
  expect(paginatedBody(data, { page: 3, pageSize: 20, total: 41 })).toEqual({
    data,
    pagination: { page: 3, pageSize: 20, total: 41, totalPages: 3 },
  });
});
