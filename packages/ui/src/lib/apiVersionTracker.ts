/**
 * @atlas
 * @kind service
 * @partOf primitive:ui
 * @uses none
 */
import type { QueryClient } from '@tanstack/react-query';

let boundQueryClient: QueryClient | null = null;
let observedApiVersion: string | null = null;

export const bindApiVersionQueryClient = (queryClient: QueryClient | null): void => {
  boundQueryClient = queryClient;
  observedApiVersion = null;
};

export const observeApiVersion = (
  version: string | null | undefined,
  queryClient: QueryClient | null = boundQueryClient,
): boolean => {
  const trimmed = version?.trim();
  if (!trimmed) return false;
  if (observedApiVersion === null) {
    observedApiVersion = trimmed;
    return false;
  }
  if (observedApiVersion === trimmed) return false;
  observedApiVersion = trimmed;
  void queryClient?.invalidateQueries({
    predicate: (query) => query.meta?.static === true,
  });
  return true;
};

export const resetObservedApiVersion = (): void => {
  observedApiVersion = null;
};
