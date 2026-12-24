/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { PaginateResponse } from '@template/sdk';

export const paginatedBody = <Row>(
  data: Row[],
  {
    pageSize,
    page = 1,
    total = data.length,
  }: Pick<PaginateResponse, 'pageSize'> & Partial<Pick<PaginateResponse, 'page' | 'total'>>,
) => ({
  data,
  pagination: {
    page,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
  } satisfies PaginateResponse,
});
