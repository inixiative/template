/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { QueryKey } from '@tanstack/react-query';
import type { PaginateResponse } from '@template/sdk';
import { useInfiniteDataQuery } from '@template/ui/hooks/useInfiniteDataQuery';
import { useEffect } from 'react';

export const useAllPages = <Row>(
  queryKey: QueryKey,
  readPage: (page: number) => Promise<{ data: Row[]; pagination: PaginateResponse }>,
) => {
  const { data, isLoading, isError, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteDataQuery<Row>({
      queryKey,
      queryFn: async (pageIndex) => {
        const page = pageIndex + 1;
        const { data, pagination } = await readPage(page);
        return {
          data,
          total: pagination.total,
          nextPage: page < pagination.totalPages ? page : undefined,
        };
      },
    });
  useEffect(() => {
    if (hasNextPage && !isError && !isFetchingNextPage) fetchNextPage();
  }, [hasNextPage, isError, isFetchingNextPage, fetchNextPage]);
  return { data, queryKey, isLoading, isError };
};
