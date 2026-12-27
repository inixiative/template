/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { hashKey, type QueryKey, type UseQueryOptions, useQuery } from '@tanstack/react-query';
import { CatchBoundary } from '@tanstack/react-router';
import { SkeletonStatus } from '@template/ui/components/primitives/SkeletonStatus';
import { ErrorCard } from '@template/ui/components/utility/ErrorCard';
import { type ReactNode, useState } from 'react';

type SkeletonProps<TQueryFnData, TData, TQueryKey extends QueryKey> = {
  query: UseQueryOptions<TQueryFnData, Error, TData, TQueryKey>;
  errorMessage?: string;
  children: (data: TData | undefined) => ReactNode;
};

type SkeletonContentProps<TData> = {
  data: TData | undefined;
  children: (data: TData | undefined) => ReactNode;
};

const SkeletonContent = <TData,>({ data, children }: SkeletonContentProps<TData>) => children(data);

export const Skeleton = <
  TQueryFnData,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
>({
  query,
  errorMessage,
  children,
}: SkeletonProps<TQueryFnData, TData, TQueryKey>) => {
  const { data, dataUpdatedAt, error, isLoadingError, isPending, refetch } = useQuery({
    ...query,
    meta: { ...query.meta, hasInlineErrorCard: true },
  });
  const dataVersion = `${hashKey(query.queryKey)}:${dataUpdatedAt}`;
  const [crash, setCrash] = useState<{ error: unknown; dataVersion: string }>();
  const hasCrashed = crash?.dataVersion === dataVersion;
  const hasFailed = isLoadingError || hasCrashed;
  const isSkeleton = isPending || hasFailed;

  const handleTryAgain = () => {
    setCrash(undefined);
    void refetch();
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] *:col-start-1 *:row-start-1">
      <SkeletonStatus isLoading={isPending} />
      <div
        style={{ visibility: hasFailed ? 'hidden' : undefined }}
        data-skeleton={isSkeleton ? '' : undefined}
        inert={isSkeleton}
      >
        <CatchBoundary
          getResetKey={() => `${dataVersion}:${hasFailed}`}
          errorComponent={() => null}
          onCatch={(crashError) => setCrash({ error: crashError, dataVersion })}
        >
          <SkeletonContent data={hasFailed ? undefined : data}>{children}</SkeletonContent>
        </CatchBoundary>
      </div>
      {hasFailed && (
        <ErrorCard
          error={isLoadingError ? error : crash?.error}
          message={errorMessage}
          reset={handleTryAgain}
        />
      )}
    </div>
  );
};
