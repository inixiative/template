/**
 * @atlas
 * @kind query
 * @partOf feature:integrations, primitive:ui
 * @uses primitive:sdk
 */
import { queryOptions } from '@tanstack/react-query';
import type { MeReadManyIntegrationFamiliesResponse } from '@template/sdk';
import type { OwnerModel } from '@template/ui/lib/authenticatedContextToOwner';
import { integrationFamilyContextQueries } from '@template/ui/lib/integrationFamilyContextQueries';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

export type OwnerIntegrationFamily = MeReadManyIntegrationFamiliesResponse['data'][number];

const pageSize = 1000;

export const ownerIntegrationFamiliesQueryOptions = (
  context: AuthenticatedContext,
  options?: { ownerModel?: OwnerModel },
) => {
  const queries = integrationFamilyContextQueries(context, options);
  return queryOptions({
    queryKey: queries.readManyQueryKey({ pageSize }),
    queryFn: async () => (await queries.readMany({ query: { pageSize } })).data,
  });
};
