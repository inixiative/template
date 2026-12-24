/**
 * @atlas
 * @kind query
 * @partOf feature:integrations, primitive:ui
 * @uses primitive:sdk
 */
import { queryOptions } from '@tanstack/react-query';
import type { MeReadManyIntegrationFamiliesResponse } from '@template/sdk';
import { integrationFamilyContextQueries } from '@template/ui/lib/integrationFamilyContextQueries';
import type { MyMembershipOwnership } from '@template/ui/lib/myMembership';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

export type OwnerIntegrationFamily = MeReadManyIntegrationFamiliesResponse['data'][number];

const pageSize = 1000;

export const ownerIntegrationFamiliesQueryOptions = (
  context: AuthenticatedContext,
  ownership?: MyMembershipOwnership,
) => {
  const queries = integrationFamilyContextQueries(context, ownership);
  return queryOptions({
    queryKey: queries.readManyQueryKey({ pageSize }),
    queryFn: async () => (await queries.readMany({ query: { pageSize } })).data,
  });
};
