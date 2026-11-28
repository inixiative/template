/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { hashKey, useQueryClient } from '@tanstack/react-query';
import { type BatchQuery, fetchAndSeedBatchQueries } from '@template/sdk';
import { makeAuthenticatedBatchSender } from '@template/ui/lib/batch/makeAuthenticatedBatchSender';
import { useAppStore } from '@template/ui/store';
import { useEffect } from 'react';

export type UseBatchQueriesOptions = {
  enabled?: boolean;
  staleTime?: number;
  gcTime?: number;
};

export const useBatchQueries = (
  queries: readonly BatchQuery[],
  { enabled = true, staleTime, gcTime }: UseBatchQueriesOptions = {},
): void => {
  const queryClient = useQueryClient();
  const spoofUserEmail = useAppStore((state) => state.auth.spoofUserEmail);
  const queriesHash = hashKey(queries.map((query) => query.queryKey));

  // biome-ignore lint/correctness/useExhaustiveDependencies: queriesHash stands for queries, which is a new array every render
  useEffect(() => {
    if (!enabled) return;
    void fetchAndSeedBatchQueries(queryClient, queries, {
      send: makeAuthenticatedBatchSender({ spoofUserEmail }),
      staleTime,
      gcTime,
    });
  }, [enabled, queryClient, spoofUserEmail, staleTime, gcTime, queriesHash]);
};
