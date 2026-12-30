/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { QueryKey } from '@tanstack/react-query';
import type { InfiniteScrollProps } from '@template/ui/components/primitives/Table';
import {
  type InfiniteDataPage,
  useInfiniteDataQuery,
} from '@template/ui/hooks/useInfiniteDataQuery';
import {
  type ListSearchFilterAndOrderState,
  useListSearchFilterAndOrderState,
} from '@template/ui/hooks/useListSearchFilterAndOrderState';
import { useScrollState } from '@template/ui/hooks/useScrollState';
import type { ListRequest } from '@template/ui/lib/listHashOf';
import {
  type ListQueryCapabilities,
  queryCapabilitiesFromOpenApi,
} from '@template/ui/lib/queryCapabilitiesFromOpenApi';
import * as React from 'react';
import { useRef } from 'react';

export type UseInfiniteDataOptions<TItem> = {
  config?: ListQueryCapabilities;
  queryKey: QueryKey;
  queryFn: (
    pageParam: number,
    filterQuery: Record<string, unknown>,
  ) => Promise<InfiniteDataPage<TItem>>;
  enabled?: boolean;
  sectionId?: string;
  scrollRestore?: boolean;
};

export type InfiniteDataResult<TItem> = ListSearchFilterAndOrderState & {
  capabilities: ListQueryCapabilities | undefined;
  hasFilters: boolean;
  data: TItem[];
  pageCount: number;
  isLoading: boolean;
  isError: boolean;
  isFetchingNextPage: boolean;
  hasNextPage: boolean;
  fetchNextPage: () => void;
  total: number | undefined;
  queryKey: QueryKey;
  infiniteScrollProps: InfiniteScrollProps;
  layoutProps: {
    sectionId: string | undefined;
    scrollRef: React.RefObject<HTMLDivElement | null>;
  };
  sectionId: string | undefined;
  scrollRef: React.RefObject<HTMLDivElement | null>;
};

export function useInfiniteData<TItem>(
  options: UseInfiniteDataOptions<TItem>,
): InfiniteDataResult<TItem> {
  const { config, queryKey, queryFn, enabled = true, sectionId, scrollRestore } = options;

  const shouldRestoreScroll = scrollRestore ?? sectionId != null;

  const [request] = queryKey as readonly [ListRequest | undefined];
  const capabilities = React.useMemo(
    () => config ?? (request?._id ? queryCapabilitiesFromOpenApi(request._id) : undefined),
    [config, request?._id],
  );

  const dataFilters = useListSearchFilterAndOrderState(capabilities);

  const fullQueryKey = [...queryKey, dataFilters.filterQuery];

  const query = useInfiniteDataQuery({
    queryKey: fullQueryKey,
    queryFn: (pageParam) => queryFn(pageParam, dataFilters.filterQuery),
    enabled,
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  useScrollState({
    id: sectionId ?? 'default',
    scrollRef,
    ready: !query.isLoading,
    enabled: shouldRestoreScroll,
  });

  const infiniteScrollProps: InfiniteScrollProps = React.useMemo(
    () => ({
      onLoadMore: query.fetchNextPage,
      hasMore: query.hasNextPage,
      isLoading: query.isFetchingNextPage,
    }),
    [query.fetchNextPage, query.hasNextPage, query.isFetchingNextPage],
  );

  const layoutProps = React.useMemo(() => ({ sectionId, scrollRef }), [sectionId]);
  const hasFilters = Boolean(dataFilters.search) || Object.keys(dataFilters.filters).length > 0;

  return {
    ...dataFilters,
    capabilities,
    hasFilters,
    data: query.data,
    pageCount: query.pageCount,
    isLoading: query.isLoading,
    isError: query.isError,
    isFetchingNextPage: query.isFetchingNextPage,
    hasNextPage: query.hasNextPage,
    fetchNextPage: query.fetchNextPage,
    total: query.total,
    queryKey: fullQueryKey,
    infiniteScrollProps,
    layoutProps,
    sectionId,
    scrollRef,
  };
}
