/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { hashKey, useQueryClient } from '@tanstack/react-query';
import { type PrefetchableBatchQuery, prefetchBatchQueries } from '@template/sdk';
import { fetchBatchResults } from '@template/ui/lib/batch/fetchBatchResults';
import { useAppStore } from '@template/ui/store';
import { useEffect } from 'react';

export const usePrefetchBatchQueries = (
  queries: readonly PrefetchableBatchQuery[],
  {
    enabled = true,
    staleTime,
    gcTime,
  }: { enabled?: boolean; staleTime?: number; gcTime?: number } = {},
): void => {
  const queryClient = useQueryClient();
  const spoofUserEmail = useAppStore((state) => state.auth.spoofUserEmail);
  const queriesHash = hashKey(queries.map((query) => query.queryKey));

  // biome-ignore lint/correctness/useExhaustiveDependencies: queriesHash stands for queries, a new array every render; spoofUserEmail re-runs the batch for the new acting user
  useEffect(() => {
    if (!enabled) return;
    void prefetchBatchQueries(queryClient, queries, {
      fetchBatchResults,
      staleTime,
      gcTime,
    });
  }, [enabled, queryClient, spoofUserEmail, staleTime, gcTime, queriesHash]);
};
