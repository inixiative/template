/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { MeReadManyIntegrationsResponse } from '@template/sdk';
import { useAllPages } from '@template/ui/hooks/useAllPages';
import {
  type IntegrationListQuery,
  integrationContextQueries,
} from '@template/ui/lib/integrationContextQueries';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

export type OwnerIntegration = MeReadManyIntegrationsResponse['data'][number];

const ownerIntegrationsListQuery: IntegrationListQuery = { pageSize: 1000 };

export const useOwnerIntegrations = (
  context: AuthenticatedContext,
  ownedByMyMembership: boolean,
) => {
  const queries = integrationContextQueries(context, { ownedByMyMembership });
  const { data, queryKey, isLoading, isError } = useAllPages<OwnerIntegration>(
    queries.readManyQueryKey(ownerIntegrationsListQuery),
    (page) => queries.readMany({ query: { ...ownerIntegrationsListQuery, page } }),
  );
  return { owner: queries.owner, integrations: data, queryKey, isLoading, isError };
};
