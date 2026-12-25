/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { type QueryKey, queryOptions } from '@tanstack/react-query';
import type { PaginateResponse } from '@template/sdk';
import type { PaginationProps } from '@template/ui/components/primitives/Pagination';
import { useDebouncedCallback } from '@template/ui/hooks/useDebounce';
import { useListSearchFilterAndOrderState } from '@template/ui/hooks/useListSearchFilterAndOrderState';
import { useLoadedData } from '@template/ui/hooks/useLoadedData';
import { useScrollState } from '@template/ui/hooks/useScrollState';
import {
  initialListPageState,
  parseOrderByStrings,
  writeToHistoryState,
  writeToHistoryStateAndUrl,
} from '@template/ui/lib/dataStatePersistence';
import { listHashOf } from '@template/ui/lib/listHashOf';
import type { QuerySlot } from '@template/ui/lib/makeContextQueries';
import type { ListQueryCapabilities } from '@template/ui/lib/queryCapabilitiesFromOpenApi';
import { useEffect, useMemo, useRef, useState } from 'react';

type ListPage = { data?: unknown[]; pagination?: PaginateResponse };
type ListRequest = { query?: Record<string, unknown> };

export type UsePaginatedDataOptions = {
  config?: ListQueryCapabilities;
  sectionId?: string;
  shareableUrl?: boolean;
  scrollRestore?: boolean;
  defaultPageSize?: number;
};

const DEBOUNCE_MS = 300;
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

export const usePaginatedData = <TListPage extends ListPage>(
  { queryKey, queryFn }: QuerySlot<TListPage>,
  {
    config,
    sectionId,
    shareableUrl = false,
    scrollRestore = sectionId != null,
    defaultPageSize = 20,
  }: UsePaginatedDataOptions = {},
) => {
  const listHash = listHashOf(queryKey);
  const stateKey = `data:${listHash}`;
  const initialState = initialListPageState(stateKey, shareableUrl);

  const [page, setPage] = useState(initialState.page ?? 1);
  const [pageSize, setPageSizeRaw] = useState(initialState.pageSize ?? defaultPageSize);

  const [pagedListHash, setPagedListHash] = useState(listHash);
  if (listHash !== pagedListHash) {
    setPagedListHash(listHash);
    setPage(1);
  }

  const initialOrderBy = initialState.orderBy
    ? parseOrderByStrings(initialState.orderBy)
    : undefined;

  const dataFilters = useListSearchFilterAndOrderState(config, () => setPage(1), {
    search: initialState.search,
    orderBy: initialOrderBy,
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  useScrollState({
    id: sectionId ?? 'default',
    scrollRef,
    ready: true,
    enabled: scrollRestore,
  });

  // Persist state to history.state (and optionally URL) on changes.
  const currentState = useMemo(
    () => ({
      page,
      pageSize,
      search: dataFilters.search,
      orderBy: dataFilters.orderBy.map(({ field, direction }) => `${field}:${direction}`),
    }),
    [page, pageSize, dataFilters.search, dataFilters.orderBy],
  );

  // Debounced write of page/search/sort to history.state (and optionally URL) whenever any persisted
  // field changes. currentState is the dep so the debounce restarts on every change; stateKey is a dep
  // so another list writes to its own slot.
  const writeState = useDebouncedCallback(
    (key: string, state: typeof currentState, toUrl: boolean) => {
      if (toUrl) return writeToHistoryStateAndUrl(key, state);
      writeToHistoryState(key, state);
    },
    DEBOUNCE_MS,
  );

  useEffect(() => {
    writeState(stateKey, currentState, shareableUrl);
  }, [shareableUrl, stateKey, currentState, writeState]);

  const setPageSize = (size: number) => {
    setPageSizeRaw(size);
    setPage(1);
  };

  const reset = () => {
    dataFilters.reset();
    setPage(1);
    setPageSizeRaw(defaultPageSize);
  };

  const [request] = queryKey as readonly [ListRequest];
  const pageQueryKey: QueryKey = [
    { ...request, query: { ...request.query, ...dataFilters.filterQuery, page, pageSize } },
  ];
  const query = queryOptions<TListPage, Error, TListPage, QueryKey>({
    queryKey: pageQueryKey,
    queryFn,
    placeholderData: (previousPage, previousQuery) => {
      if (!previousPage?.data?.length || !previousQuery) return undefined;
      return listHashOf(previousQuery.queryKey) === listHashOf(pageQueryKey)
        ? previousPage
        : undefined;
    },
  });

  const total = useLoadedData(query)?.pagination?.total;
  const totalPages = total === undefined ? page : Math.max(1, Math.ceil(total / pageSize));
  if (page > totalPages) setPage(totalPages);

  const pagination: PaginationProps | undefined =
    total && total > Math.min(pageSize, defaultPageSize)
      ? {
          currentPage: page,
          totalPages,
          onPageChange: setPage,
          totalRecords: total,
          pageSize,
          pageSizeOptions: PAGE_SIZE_OPTIONS,
          onPageSizeChange: setPageSize,
        }
      : undefined;

  const layoutProps = useMemo(() => ({ sectionId, scrollRef }), [sectionId]);

  return {
    ...dataFilters,
    page,
    pageSize,
    setPage,
    setPageSize,
    reset,
    query,
    pagination,
    layoutProps,
    sectionId,
    scrollRef,
  };
};
