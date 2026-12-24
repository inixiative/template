/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { type QueryKey, queryOptions } from '@tanstack/react-query';
import type { PaginateResponse } from '@template/sdk';
import { useLoadedData } from '@template/ui/hooks/useLoadedData';
import { usePaginatedData } from '@template/ui/hooks/usePaginatedData';
import { listHashOf } from '@template/ui/lib/listHashOf';
import type { QuerySlot } from '@template/ui/lib/makeContextQueries';
import type { ListQueryCapabilities } from '@template/ui/lib/queryCapabilitiesFromOpenApi';

type PaginatedList = { data?: unknown[]; pagination?: PaginateResponse };
type ListRequest = { query?: Record<string, unknown> };

const PAGE_SIZE = 20;

const PAGING_ONLY: ListQueryCapabilities = {
  searchableFields: [],
  orderableFields: [],
  enumFilters: [],
  canSearch: false,
  canOrder: false,
};

export const usePaginatedQuery = <TList extends PaginatedList>({
  queryKey,
  queryFn,
}: QuerySlot<TList>) => {
  const [request] = queryKey as readonly [ListRequest];
  const listHash = listHashOf(queryKey);
  const { page, query, setPage, paginationProps } = usePaginatedData({
    config: PAGING_ONLY,
    sectionId: listHash,
    scrollRestore: false,
    defaultPageSize: PAGE_SIZE,
  });

  const pageQuery = queryOptions<TList, Error, TList, QueryKey>({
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
    pagination: total > PAGE_SIZE ? paginationProps(total) : undefined,
  };
};
