/**
 * @atlas
 * @kind hook
 * @partOf feature:billing, primitive:ui
 * @uses primitive:sdk
 */
import { useQuery } from '@tanstack/react-query';
import type { MeReadManyBillingAccountsResponse } from '@template/sdk';
import {
  type BillingAccountListQuery,
  billingAccountContextQueries,
} from '@template/ui/lib/billingAccountContextQueries';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

export type OwnerBillingAccount = MeReadManyBillingAccountsResponse['data'][number];

const ownerBillingAccountsListQuery: BillingAccountListQuery = { pageSize: 1000 };

export const useOwnerBillingAccounts = (
  context: AuthenticatedContext,
  ownedByMyMembership: boolean,
) => {
  const queries = billingAccountContextQueries(context, { ownedByMyMembership });
  const queryKey = queries.readManyQueryKey(ownerBillingAccountsListQuery);
  const { data, isLoading, isError } = useQuery({
    queryKey,
    queryFn: async () => (await queries.readMany({ query: ownerBillingAccountsListQuery })).data,
    throwOnError: false,
  });
  return {
    owner: queries.owner,
    create: queries.create,
    billingAccounts: data ?? [],
    queryKey,
    isLoading,
    isError,
  };
};
