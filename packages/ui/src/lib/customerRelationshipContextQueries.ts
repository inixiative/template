/**
 * @atlas
 * @kind query
 * @partOf primitive:ui
 * @uses primitive:sdk, primitive:batch
 */
import { type CustomerRelationshipReadResponse, type PaginateResponse, sdk } from '@template/sdk';
import type { QuerySlot } from '@template/ui/lib/apiQueryOptions';
import { apiBatchQuery } from '@template/ui/lib/batch/apiBatchQuery';
import { ownerOperationTarget } from '@template/ui/lib/ownerOperationTarget';
import type { TenantContext } from '@template/ui/store/types/tenant';

type CompleteCustomerRelationship = CustomerRelationshipReadResponse['data'];

export type CustomerRelationshipRow = Partial<CompleteCustomerRelationship> &
  Pick<CompleteCustomerRelationship, 'id'>;

export type CustomerRelationshipPage = {
  data: CustomerRelationshipRow[];
  pagination: PaginateResponse;
};

type CustomerRelationshipLists = Record<
  'customers' | 'providers',
  QuerySlot<CustomerRelationshipPage>
>;

export const customerRelationshipContextQueries = (
  context: TenantContext,
  query?: { search?: string },
): CustomerRelationshipLists => {
  const { module, path } = ownerOperationTarget(context);
  const options = path ? { path, query } : { query };
  return {
    customers: apiBatchQuery(sdk[module].customer.readMany, options),
    providers: apiBatchQuery(sdk[module].provider.readMany, options),
  };
};
