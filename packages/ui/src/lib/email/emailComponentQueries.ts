/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import {
  type MeReadManyEmailComponentsResponse,
  meReadManyEmailComponents,
  meReadManyEmailComponentsQueryKey,
  organizationReadManyEmailComponents,
  organizationReadManyEmailComponentsQueryKey,
  spaceReadManyEmailComponents,
  spaceReadManyEmailComponentsQueryKey,
} from '@template/sdk';
import { apiQuery } from '@template/ui/lib/apiQuery';
import { makeContextQueries, type QuerySlot } from '@template/ui/lib/makeContextQueries';
import { type OwnerKeys, ownerForTenantContext } from '@template/ui/lib/tenantOwner';

export type EmailComponentQueries = {
  owner: OwnerKeys;
  list: QuerySlot<MeReadManyEmailComponentsResponse>;
};

export const emailComponentQueries = makeContextQueries()<EmailComponentQueries>({
  user: ({ user }) => ({
    owner: ownerForTenantContext({ type: 'user' }, user.id),
    list: {
      queryKey: meReadManyEmailComponentsQueryKey(),
      queryFn: apiQuery(meReadManyEmailComponents<true>),
    },
  }),
  organization: ({ organization }) => ({
    owner: ownerForTenantContext({ type: 'organization', organization }, null),
    list: {
      queryKey: organizationReadManyEmailComponentsQueryKey({ path: { id: organization.id } }),
      queryFn: apiQuery(organizationReadManyEmailComponents<true>),
    },
  }),
  space: ({ organization, space }) => ({
    owner: ownerForTenantContext({ type: 'space', organization, space }, null),
    list: {
      queryKey: spaceReadManyEmailComponentsQueryKey({ path: { id: space.id } }),
      queryFn: apiQuery(spaceReadManyEmailComponents<true>),
    },
  }),
});
