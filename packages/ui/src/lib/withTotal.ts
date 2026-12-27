/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { PaginateResponse } from '@template/sdk';

export const withTotal = (
  pagination: PaginateResponse | undefined,
  delta: number,
): PaginateResponse | undefined => {
  if (pagination?.total === undefined) return pagination;
  const total = Math.max(0, pagination.total + delta);
  return {
    ...pagination,
    total,
    totalPages: pagination.pageSize
      ? Math.ceil(total / pagination.pageSize)
      : pagination.totalPages,
  };
};
