/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { hashKey, type QueryKey, type UseQueryOptions, useQuery } from '@tanstack/react-query';
import { CatchBoundary } from '@tanstack/react-router';
import { SkeletonContext, useIsSkeleton } from '@template/ui/components/primitives/SkeletonContext';
import { SkeletonStatus } from '@template/ui/components/primitives/SkeletonStatus';
import { ErrorCard } from '@template/ui/components/utility/ErrorCard';
import { reportBrowserError } from '@template/ui/lib/browserTelemetry';
import type { ReactNode } from 'react';

type SkeletonProps<TQueryFnData, TData, TQueryKey extends QueryKey> = {
  query: UseQueryOptions<TQueryFnData, Error, TData, TQueryKey>;
  errorMessage?: string;
  children: (data: TData | undefined) => ReactNode;
};

const SkeletonReader = <TQueryFnData, TData, TQueryKey extends QueryKey>({
  query,
  errorMessage,
  children,
}: SkeletonProps<TQueryFnData, TData, TQueryKey>) => {
  const isInsideSkeleton = useIsSkeleton();
  const { data, error, isFetching, isLoadingError, isPending, refetch } = useQuery(query);
  if (isLoadingError && !isFetching)
    return <ErrorCard error={error} message={errorMessage} reset={refetch} />;

  const isLoading = isPending || isLoadingError;
  return (
    <SkeletonContext value={isInsideSkeleton || isLoading}>
      {!isInsideSkeleton && <SkeletonStatus isLoading={isLoading} />}
      {children(data)}
    </SkeletonContext>
  );
};

export const Skeleton = <TQueryFnData, TData = TQueryFnData, TQueryKey extends QueryKey = QueryKey>(
  props: SkeletonProps<TQueryFnData, TData, TQueryKey>,
) => (
  <CatchBoundary
    getResetKey={() => hashKey(props.query.queryKey)}
    errorComponent={ErrorCard}
    onCatch={reportBrowserError}
  >
    <SkeletonReader {...props} />
  </CatchBoundary>
);
