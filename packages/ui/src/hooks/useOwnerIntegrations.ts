/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { MeReadManyIntegrationsResponse } from '@template/sdk';
import { useInfiniteDataQuery } from '@template/ui/hooks/useInfiniteDataQuery';
import {
  type IntegrationListQuery,
  integrationContextQueries,
} from '@template/ui/lib/integrationContextQueries';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { useEffect } from 'react';

export type OwnerIntegration = MeReadManyIntegrationsResponse['data'][number];

const ownerIntegrationsListQuery: IntegrationListQuery = { pageSize: 1000 };

export const useOwnerIntegrations = (
  context: AuthenticatedContext,
  ownedByMyMembership: boolean,
) => {
  const queries = integrationContextQueries(context, { ownedByMyMembership });
  const { data, queryKey, isLoading, isError, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteDataQuery<OwnerIntegration>({
      queryKey: queries.readManyQueryKey(ownerIntegrationsListQuery),
      queryFn: async (pageParam) => {
        const page = pageParam + 1;
        const { data: integrations, pagination } = await queries.readMany({
          query: { ...ownerIntegrationsListQuery, page },
        });
        return {
          data: integrations,
          total: pagination.total,
          nextPage: page < (pagination.totalPages ?? 0) ? page : undefined,
        };
      },
    });
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  return { owner: queries.owner, integrations: data, queryKey, isLoading, isError };
};
