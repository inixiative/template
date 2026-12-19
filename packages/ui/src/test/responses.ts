/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { PaginateResponse } from '@template/sdk';

export const jsonResponse = <Body = never>(body: NoInfer<Body>, status = 200) =>
  Response.json(body, { status });

type PageOptions =
  | { pageSize: number; page?: never; total?: never }
  | Pick<PaginateResponse, 'pageSize' | 'page' | 'total'>;

export const pageBody = <Row>(
  data: Row[],
  { pageSize, page = 1, total = data.length }: PageOptions,
) => {
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new Error('Expected a positive page size');
  return {
    data,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    } satisfies PaginateResponse,
  };
};
