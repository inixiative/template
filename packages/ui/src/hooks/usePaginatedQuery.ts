/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { type QueryKey, queryOptions } from '@tanstack/react-query';
import type { PaginateResponse } from '@template/sdk';
import { useLoadedData } from '@template/ui/hooks/useLoadedData';
import { DEFAULT_PAGE_SIZE, usePaginatedData } from '@template/ui/hooks/usePaginatedData';
import { listHashOf } from '@template/ui/lib/listHashOf';
import type { QuerySlot } from '@template/ui/lib/makeContextQueries';
import type { ListQueryCapabilities } from '@template/ui/lib/queryCapabilitiesFromOpenApi';

type ListPage = { data?: unknown[]; pagination?: PaginateResponse };
type ListRequest = { query?: Record<string, unknown> };

const PAGINATION_ONLY: ListQueryCapabilities = {
  searchableFields: [],
  orderableFields: [],
  enumFilters: [],
  canSearch: false,
  canOrder: false,
};

export const usePaginatedQuery = <TListPage extends ListPage>({
  queryKey,
  queryFn,
}: QuerySlot<TListPage>) => {
  const [request] = queryKey as readonly [ListRequest];
  const listHash = listHashOf(queryKey);
  const { page, pageSize, query, setPage, paginationProps } = usePaginatedData({
    config: PAGINATION_ONLY,
    sectionId: listHash,
    scrollRestore: false,
  });

  const pageQuery = queryOptions<TListPage, Error, TListPage, QueryKey>({
    queryKey: [{ ...request, query: { ...request.query, ...query } }],
    queryFn,
    placeholderData: (previousPage, previousQuery) => {
      if (!previousPage?.data?.length || !previousQuery) return undefined;
      return listHashOf(previousQuery.queryKey) === listHash ? previousPage : undefined;
    },
  });

  const { total = 0, totalPages = page } = useLoadedData(pageQuery)?.pagination ?? {};
  const lastPage = Math.max(1, totalPages);
  if (page > lastPage) setPage(lastPage);

  return {
    query: pageQuery,
    pagination: total > Math.min(pageSize, DEFAULT_PAGE_SIZE) ? paginationProps(total) : undefined,
  };
};
