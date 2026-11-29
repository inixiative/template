/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import {
  hashKey,
  type QueryClient,
  type QueryFunction,
  type QueryMeta,
} from '@tanstack/react-query';
import type { BatchQuery } from '@template/sdk';
import {
  type BatchEntryResponse,
  fetchBatchResults,
} from '@template/ui/lib/batch/fetchBatchResults';

export type PrefetchableBatchQuery<TData = unknown> = BatchQuery & {
  readonly queryFn: QueryFunction<TData>;
  readonly meta?: QueryMeta;
};

const isSeedableBatchEntry = (response: BatchEntryResponse) =>
  response.status >= 200 &&
  response.status < 300 &&
  typeof response.body === 'object' &&
  response.body !== null &&
  'data' in response.body &&
  typeof response.body.data === 'object' &&
  response.body.data !== null;

const isRefusedByItsRoute = (response: BatchEntryResponse) =>
  response.status >= 400 && response.status < 500;

const isUncachedOrStale = (
  queryClient: QueryClient,
  query: PrefetchableBatchQuery,
  staleTime?: number,
): boolean => {
  const cachedQuery = queryClient.getQueryCache().find({ queryKey: query.queryKey, exact: true });
  if (!cachedQuery) return true;
  if (cachedQuery.state.fetchStatus !== 'idle') return false;
  const configured =
    staleTime ?? queryClient.defaultQueryOptions({ queryKey: query.queryKey }).staleTime;
  return cachedQuery.isStaleByTime(
    typeof configured === 'function' ? configured(cachedQuery) : configured,
  );
};

export const prefetchBatchQueries = async (
  queryClient: QueryClient,
  queries: readonly PrefetchableBatchQuery[],
  { staleTime, gcTime }: { staleTime?: number; gcTime?: number } = {},
): Promise<void> => {
  const seenQueryHashes = new Set<string>();
  const pending = queries.filter((query) => {
    const queryHash = hashKey(query.queryKey);
    if (seenQueryHashes.has(queryHash)) return false;
    seenQueryHashes.add(queryHash);
    return isUncachedOrStale(queryClient, query, staleTime);
  });
  if (pending.length === 0) return;

  let isBatchSettled = false;
  let batchResults: ReturnType<typeof fetchBatchResults> | undefined;
  const fetchBatchResultsOnce = () => {
    batchResults ??= fetchBatchResults(pending.map(({ path, headers }) => ({ path, headers })));
    return batchResults;
  };

  await Promise.all(
    pending.map((query, index) => {
      let isAnsweredByBatch = false;
      return queryClient.prefetchQuery({
        queryKey: query.queryKey,
        meta: query.meta,
        staleTime: 0,
        ...(gcTime !== undefined && { gcTime }),
        queryFn: async (context) => {
          if (isBatchSettled || isAnsweredByBatch) return query.queryFn(context);
          isAnsweredByBatch = true;
          const response = (await fetchBatchResultsOnce())?.[index];
          context.signal.throwIfAborted();
          if (response && isSeedableBatchEntry(response)) return response.body;
          if (response && isRefusedByItsRoute(response)) throw response.body || {};
          return query.queryFn(context);
        },
      });
    }),
  );
  isBatchSettled = true;
  batchResults = undefined;
};
