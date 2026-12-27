/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import {
  type MeReadManyEmailTemplatesResponse,
  meReadManyEmailTemplates,
  meReadManyEmailTemplatesQueryKey,
  organizationReadManyEmailTemplates,
  organizationReadManyEmailTemplatesQueryKey,
  spaceReadManyEmailTemplates,
  spaceReadManyEmailTemplatesQueryKey,
} from '@template/sdk';
import { apiQuery } from '@template/ui/lib/apiQuery';
import { makeContextQueries, type QuerySlot } from '@template/ui/lib/makeContextQueries';
import { type OwnerKeys, ownerForTenantContext } from '@template/ui/lib/tenantOwner';

export type EmailTemplateQueries = {
  owner: OwnerKeys;
  list: QuerySlot<MeReadManyEmailTemplatesResponse>;
};

export const emailTemplateQueries = makeContextQueries()<EmailTemplateQueries>({
  user: ({ user }) => ({
    owner: ownerForTenantContext({ type: 'user' }, user.id),
    list: {
      queryKey: meReadManyEmailTemplatesQueryKey(),
      queryFn: apiQuery(meReadManyEmailTemplates<true>),
    },
  }),
  organization: ({ organization }) => ({
    owner: ownerForTenantContext({ type: 'organization', organization }, null),
    list: {
      queryKey: organizationReadManyEmailTemplatesQueryKey({ path: { id: organization.id } }),
      queryFn: apiQuery(organizationReadManyEmailTemplates<true>),
    },
  }),
  space: ({ organization, space }) => ({
    owner: ownerForTenantContext({ type: 'space', organization, space }, null),
    list: {
      queryKey: spaceReadManyEmailTemplatesQueryKey({ path: { id: space.id } }),
      queryFn: apiQuery(spaceReadManyEmailTemplates<true>),
    },
  }),
});
