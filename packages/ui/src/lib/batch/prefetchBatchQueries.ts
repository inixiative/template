/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui, primitive:batch
 * @uses primitive:sdk
 */
import type { FetchQueryOptions, QueryClient, QueryFunction } from '@tanstack/react-query';
import type { BatchQuery, BatchSubrequest } from '@template/sdk';
import {
  type BatchEntryResponse,
  fetchBatchResults,
} from '@template/ui/lib/batch/fetchBatchResults';
import { isUndefined, omitBy } from 'es-toolkit';

export type PrefetchableBatchQuery = BatchQuery & { readonly queryFn: QueryFunction } & Pick<
    FetchQueryOptions,
    'meta' | 'staleTime' | 'gcTime'
  >;

type BatchAnswer = BatchEntryResponse | undefined;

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

const makeBatchJoiner = () => {
  let waiting: { request: BatchSubrequest; answer: (response: BatchAnswer) => void }[] = [];
  const sendWaiting = async () => {
    const sending = waiting;
    waiting = [];
    const answers = await fetchBatchResults(sending.map(({ request }) => request)).catch(() => []);
    for (const [index, { answer }] of sending.entries()) answer(answers[index]);
  };
  return (request: BatchSubrequest) =>
    new Promise<BatchAnswer>((answer) => {
      // why: a timer, not a microtask, so fetches React Query resumes together (back online) share one batch.
      if (waiting.length === 0) setTimeout(sendWaiting, 0);
      waiting.push({ request, answer });
    });
};

export const prefetchBatchQueries = async (
  queryClient: QueryClient,
  queries: readonly PrefetchableBatchQuery[],
): Promise<void> => {
  const joinBatch = makeBatchJoiner();
  let isSettled = false;

  await Promise.all(
    queries.map((query) => {
      let hasJoinedBatch = false;
      let rateLimitedAfterGroupedRetry = false;
      return queryClient.prefetchQuery({
        queryKey: query.queryKey,
        // why: an explicit undefined would replace the client's default staleTime and gcTime.
        ...omitBy(
          { meta: query.meta, staleTime: query.staleTime, gcTime: query.gcTime },
          isUndefined,
        ),
        // why: if the batch already waited and retried a 429 together, don't let React Query fan
        // out into N individual retries against the same rate-limit window.
        retry: (failureCount, error) => {
          if (rateLimitedAfterGroupedRetry) return false;
          const defaultRetry = queryClient.getDefaultOptions().queries?.retry;
          if (typeof defaultRetry === 'function') return defaultRetry(failureCount, error);
          if (typeof defaultRetry === 'number') return failureCount < defaultRetry;
          if (defaultRetry === true) return true;
          return false;
        },
        queryFn: async (context) => {
          if (isSettled || hasJoinedBatch) return query.queryFn(context);
          hasJoinedBatch = true;
          const response = await joinBatch(query);
          context.signal.throwIfAborted();
          if (response && isSeedableBatchEntry(response)) return response.body;
          if (response && isRefusedByItsRoute(response)) {
            if (response.status === 429) rateLimitedAfterGroupedRetry = true;
            throw response.body || {};
          }
          return query.queryFn(context);
        },
      });
    }),
  );
  isSettled = true;
};
