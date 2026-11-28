/**
 * @atlas
 * @kind utils
 * @partOf primitive:sdk
 * @uses none
 */
import { hashKey, type QueryClient } from '@tanstack/react-query';
import type { BatchQuery } from '@template/sdk/batch/batchQuery';
import { inFlightBatchQueriesOf } from '@template/sdk/batch/inFlightBatchQueriesOf';
import type { BatchExecuteResponse } from '@template/sdk/generated/types.gen';

export type BatchRequestResult = BatchExecuteResponse['data']['batch'][number][number];

export type BatchRequestSender = (
  paths: string[],
) => Promise<readonly (BatchRequestResult | undefined)[] | undefined>;

export type FetchAndSeedBatchQueriesOptions = {
  send: BatchRequestSender;
  skipCached?: boolean;
  staleTime?: number;
  gcTime?: number;
};

export type FetchAndSeedBatchQueriesResult = {
  loaded: BatchQuery[];
  failed: BatchQuery[];
  skipped: BatchQuery[];
};

const isSeedableBody = (body: unknown): body is { data: object } =>
  typeof body === 'object' &&
  body !== null &&
  'data' in body &&
  typeof body.data === 'object' &&
  body.data !== null;

const isSuccess = (result: BatchRequestResult | undefined): result is BatchRequestResult =>
  result !== undefined && result.status >= 200 && result.status < 300;

export const fetchAndSeedBatchQueries = async (
  queryClient: QueryClient,
  queries: readonly BatchQuery[],
  { send, skipCached = true, staleTime, gcTime }: FetchAndSeedBatchQueriesOptions,
): Promise<FetchAndSeedBatchQueriesResult> => {
  const inFlight = inFlightBatchQueriesOf(queryClient);
  const skipped: BatchQuery[] = [];
  const pending: BatchQuery[] = [];

  for (const query of queries) {
    if (staleTime !== undefined || gcTime !== undefined) {
      queryClient.setQueryDefaults(query.queryKey, {
        ...(staleTime !== undefined && { staleTime }),
        ...(gcTime !== undefined && { gcTime }),
      });
    }
    const isCached = skipCached && queryClient.getQueryData(query.queryKey) !== undefined;
    if (isCached || inFlight.has(hashKey(query.queryKey))) skipped.push(query);
    else pending.push(query);
  }

  if (pending.length === 0) return { loaded: [], failed: [], skipped };

  const seeding = send(pending.map((query) => query.path))
    .catch(() => undefined)
    .then((results) => {
      const loaded: BatchQuery[] = [];
      const failed: BatchQuery[] = [];
      for (const [index, query] of pending.entries()) {
        const result = results?.[index];
        if (!isSuccess(result) || !isSeedableBody(result.body)) {
          failed.push(query);
          continue;
        }
        queryClient.setQueryData(query.queryKey, result.body);
        loaded.push(query);
      }
      return { loaded, failed, skipped };
    });

  const settled = seeding.then(() => undefined);
  for (const query of pending) inFlight.set(hashKey(query.queryKey), settled);

  const outcome = await seeding;
  for (const query of pending) {
    const hash = hashKey(query.queryKey);
    if (inFlight.get(hash) === settled) inFlight.delete(hash);
  }
  return outcome;
};
