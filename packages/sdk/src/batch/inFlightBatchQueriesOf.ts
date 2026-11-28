/**
 * @atlas
 * @kind registry
 * @partOf primitive:sdk
 * @uses none
 */
import type { QueryClient } from '@tanstack/react-query';

const inFlightByQueryClient = new WeakMap<QueryClient, Map<string, Promise<void>>>();

export const inFlightBatchQueriesOf = (queryClient: QueryClient): Map<string, Promise<void>> => {
  const existing = inFlightByQueryClient.get(queryClient);
  if (existing) return existing;
  const created = new Map<string, Promise<void>>();
  inFlightByQueryClient.set(queryClient, created);
  return created;
};
