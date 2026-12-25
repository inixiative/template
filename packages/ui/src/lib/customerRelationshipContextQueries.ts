/**
 * @atlas
 * @kind query
 * @partOf primitive:ui
 * @uses primitive:sdk, primitive:batch
 */
import {
  type CustomerRelationshipReadResponse,
  meReadManyCustomers,
  meReadManyProviders,
  organizationReadManyCustomers,
  organizationReadManyProviders,
  type PaginateResponse,
  spaceReadManyCustomers,
  spaceReadManyProviders,
} from '@template/sdk';
import { apiBatchQuery } from '@template/ui/lib/batch/apiBatchQuery';
import { makeContextQueries, type QuerySlot } from '@template/ui/lib/makeContextQueries';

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

export const customerRelationshipContextQueries = makeContextQueries<{
  search?: string;
}>()<CustomerRelationshipLists>({
  user: (_args, query) => ({
    customers: apiBatchQuery(meReadManyCustomers<true>, { query }),
    providers: apiBatchQuery(meReadManyProviders<true>, { query }),
  }),
  organization: ({ organization }, query) => {
    const path = { id: organization.id };
    return {
      customers: apiBatchQuery(organizationReadManyCustomers<true>, { path, query }),
      providers: apiBatchQuery(organizationReadManyProviders<true>, { path, query }),
    };
  },
  space: ({ space }, query) => {
    const path = { id: space.id };
    return {
      customers: apiBatchQuery(spaceReadManyCustomers<true>, { path, query }),
      providers: apiBatchQuery(spaceReadManyProviders<true>, { path, query }),
    };
  },
});
