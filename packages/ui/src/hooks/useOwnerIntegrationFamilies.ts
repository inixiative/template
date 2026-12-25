/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { useQuery } from '@tanstack/react-query';
import type { MeReadManyIntegrationFamiliesResponse } from '@template/sdk';
import {
  type IntegrationFamilyListQuery,
  integrationFamilyContextQueries,
} from '@template/ui/lib/integrationFamilyContextQueries';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

export type OwnerIntegrationFamily = MeReadManyIntegrationFamiliesResponse['data'][number];

const ownerIntegrationFamiliesListQuery: IntegrationFamilyListQuery = { pageSize: 1000 };

export const useOwnerIntegrationFamilies = (
  context: AuthenticatedContext,
  ownedByMyMembership: boolean,
) => {
  const queries = integrationFamilyContextQueries(context, { ownedByMyMembership });
  const queryKey = queries.readManyQueryKey(ownerIntegrationFamiliesListQuery);
  const { data, isLoading, isError } = useQuery({
    queryKey,
    queryFn: async () =>
      (await queries.readMany({ query: ownerIntegrationFamiliesListQuery })).data,
    throwOnError: false,
  });
  return {
    owner: queries.owner,
    create: queries.create,
    integrationFamilies: data ?? [],
    queryKey,
    isLoading,
    isError,
  };
};
