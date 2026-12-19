/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { expect, test } from 'bun:test';
import type { MeReadManyIntegrationFamiliesResponse } from '@template/sdk';
import { jsonResponse, pageBody } from '@template/ui/test/responses';

test('an empty SDK page returns zero pages', async () => {
  const result = jsonResponse<MeReadManyIntegrationFamiliesResponse>(
    pageBody([], { pageSize: 20 }),
  );
  expect(result.status).toBe(200);
  expect(await result.json()).toEqual({
    data: [],
    pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
  });
});

test('a partial page preserves the rows supplied by the test and the full count', () => {
  const data = [{ id: 'last' }];
  expect(pageBody(data, { page: 3, pageSize: 20, total: 41 })).toEqual({
    data,
    pagination: { page: 3, pageSize: 20, total: 41, totalPages: 3 },
  });
});

test('a response captures the current fixture state and status', async () => {
  const data = { name: 'first' };
  const result = jsonResponse<{ data: { name: string } }>({ data }, 201);
  data.name = 'edited';
  expect(result.status).toBe(201);
  expect(await result.json()).toEqual({ data: { name: 'first' } });
});

test('a zero page size cannot serialize an invalid page count', () => {
  expect(() => pageBody([], { pageSize: 0 })).toThrow('positive page size');
});
