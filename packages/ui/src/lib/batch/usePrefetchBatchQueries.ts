/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui, primitive:batch
 * @uses primitive:sdk
 */
import { hashKey, useQueryClient } from '@tanstack/react-query';
import {
  type PrefetchableBatchQuery,
  prefetchBatchQueries,
} from '@template/ui/lib/batch/prefetchBatchQueries';
import { useAppStore } from '@template/ui/store';
import { useRef } from 'react';

export const usePrefetchBatchQueries = (
  queries: readonly PrefetchableBatchQuery[],
  { enabled = true }: { enabled?: boolean } = {},
): void => {
  const queryClient = useQueryClient();
  const spoofUserEmail = useAppStore((state) => state.auth.spoofUserEmail);
  const prefetchedBatchHash = useRef<string | undefined>(undefined);
  const batchHash = hashKey([spoofUserEmail, queries.map((query) => query.queryKey)]);

  if (!enabled || prefetchedBatchHash.current === batchHash) return;
  prefetchedBatchHash.current = batchHash;
  void prefetchBatchQueries(queryClient, queries);
};
