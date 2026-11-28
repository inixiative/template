/**
 * @atlas
 * @kind utils
 * @partOf primitive:sdk
 * @uses none
 */
import {
  hashKey,
  type QueryClient,
  type QueryFunction,
  type QueryMeta,
} from '@tanstack/react-query';
import type { BatchQuery } from '@template/sdk/batch/batchQuery';
import type { BatchExecuteResponse } from '@template/sdk/generated/types.gen';

export type BatchEntryResponse = BatchExecuteResponse['data']['batch'][number][number];

export type BatchResultsFetcher = (
  paths: string[],
) => Promise<readonly (BatchEntryResponse | undefined)[] | undefined>;

export type PrefetchableBatchQuery<TData = unknown> = BatchQuery & {
  readonly queryFn: QueryFunction<TData>;
  readonly meta?: QueryMeta;
};

export type PrefetchBatchQueriesOptions = {
  fetchBatchResults: BatchResultsFetcher;
  staleTime?: number;
  gcTime?: number;
};

const isSeedable = (response: BatchEntryResponse | undefined): response is BatchEntryResponse =>
  response !== undefined &&
  response.status >= 200 &&
  response.status < 300 &&
  typeof response.body === 'object' &&
  response.body !== null &&
  'data' in response.body &&
  typeof response.body.data === 'object' &&
  response.body.data !== null;

const needsFetching = (
  queryClient: QueryClient,
  query: PrefetchableBatchQuery,
  staleTime?: number,
): boolean => {
  const cachedQuery = queryClient
    .getQueryCache()
    .build(queryClient, { queryKey: query.queryKey, meta: query.meta });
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
  { fetchBatchResults, staleTime, gcTime }: PrefetchBatchQueriesOptions,
): Promise<void> => {
  for (const query of queries) {
    if (query.meta) queryClient.setQueryDefaults(query.queryKey, { meta: query.meta });
  }
  const pending = queries.filter(
    (query, index) =>
      queries.findIndex((other) => hashKey(other.queryKey) === hashKey(query.queryKey)) === index &&
      needsFetching(queryClient, query, staleTime),
  );
  if (pending.length === 0) return;

  const results = Promise.resolve()
    .then(() => fetchBatchResults(pending.map((query) => query.path)))
    .catch(() => undefined);

  await Promise.all(
    pending.map((query, index) => {
      let isAnsweredByBatch = false;
      return queryClient.prefetchQuery({
        queryKey: query.queryKey,
        meta: query.meta,
        staleTime: 0,
        ...(gcTime !== undefined && { gcTime }),
        queryFn: async (context) => {
          if (isAnsweredByBatch) return query.queryFn(context);
          isAnsweredByBatch = true;
          const response = (await results)?.[index];
          return isSeedable(response) ? response.body : query.queryFn(context);
        },
      });
    }),
  );
};
