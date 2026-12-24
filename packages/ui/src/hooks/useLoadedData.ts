/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses none
 */
import { type QueryKey, type UseQueryOptions, useQuery } from '@tanstack/react-query';

// why: never fetches; it only shares what a `Skeleton` on the same page has loaded
export const useLoadedData = <
  TQueryFnData,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
>(
  query: UseQueryOptions<TQueryFnData, Error, TData, TQueryKey>,
) => useQuery({ ...query, enabled: false }).data;
