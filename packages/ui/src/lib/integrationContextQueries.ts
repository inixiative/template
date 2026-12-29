/**
 * @atlas
 * @kind query
 * @partOf primitive:ui
 * @uses none
 */

import {
  contextTypeToOwnerModel,
  type OwnerModel,
} from '@template/ui/lib/authenticatedContextToOwner';
import { integrationOwnerQueries } from '@template/ui/lib/integrationOwnerQueries';
import { makeContextQueries } from '@template/ui/lib/makeContextQueries';
import { myOrganizationUser, mySpaceUser } from '@template/ui/lib/myMembership';

export const integrationContextQueries = makeContextQueries<{ ownerModel?: OwnerModel }>()({
  user: (_args, options) => {
    contextTypeToOwnerModel('user', options?.ownerModel);
    return integrationOwnerQueries.User();
  },
  organization: ({ organization }, options) =>
    contextTypeToOwnerModel('organization', options?.ownerModel) === 'OrganizationUser'
      ? integrationOwnerQueries.OrganizationUser(myOrganizationUser(organization.id).id)
      : integrationOwnerQueries.Organization(organization.id),
  space: ({ space }, options) =>
    contextTypeToOwnerModel('space', options?.ownerModel) === 'SpaceUser'
      ? integrationOwnerQueries.SpaceUser(mySpaceUser(space.id).id)
      : integrationOwnerQueries.Space(space.id),
});
