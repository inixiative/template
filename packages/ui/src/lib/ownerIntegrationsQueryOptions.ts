/**
 * @atlas
 * @kind query
 * @partOf feature:integrations, primitive:ui
 * @uses primitive:sdk
 */
import { queryOptions } from '@tanstack/react-query';
import type { MeReadManyIntegrationsResponse } from '@template/sdk';
import { integrationContextQueries } from '@template/ui/lib/integrationContextQueries';
import type { MyMembershipOwnership } from '@template/ui/lib/myMembership';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { range } from 'es-toolkit';

export type OwnerIntegration = MeReadManyIntegrationsResponse['data'][number];

const pageSize = 1000;

export const ownerIntegrationsQueryOptions = (
  context: AuthenticatedContext,
  ownership?: MyMembershipOwnership,
) => {
  const queries = integrationContextQueries(context, ownership);
  const fetchPage = (page: number) => queries.readMany({ query: { pageSize, page } });
  return queryOptions({
    queryKey: queries.readManyQueryKey({ pageSize }),
    queryFn: async (): Promise<OwnerIntegration[]> => {
      const { data, pagination } = await fetchPage(1);
      const laterPages = await Promise.all(
        range(2, (pagination.totalPages ?? 1) + 1).map(fetchPage),
      );
      return [...data, ...laterPages.flatMap((page) => page.data)];
    },
  });
};
