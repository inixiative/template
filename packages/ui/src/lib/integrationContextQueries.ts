/**
 * @atlas
 * @kind query
 * @partOf primitive:ui
 * @uses none
 */
import { integrationOwnerQueries } from '@template/ui/lib/integrationOwnerQueries';
import { makeContextQueries } from '@template/ui/lib/makeContextQueries';
import {
  type MyMembershipOwnership,
  myOrganizationUser,
  mySpaceUser,
} from '@template/ui/lib/myMembership';

export const integrationContextQueries = makeContextQueries<MyMembershipOwnership>()({
  user: () => integrationOwnerQueries.User(),
  organization: ({ organization }, ownership) =>
    ownership?.ownedByMyMembership
      ? integrationOwnerQueries.OrganizationUser(myOrganizationUser(organization.id).id)
      : integrationOwnerQueries.Organization(organization.id),
  space: ({ space }, ownership) =>
    ownership?.ownedByMyMembership
      ? integrationOwnerQueries.SpaceUser(mySpaceUser(space.id).id)
      : integrationOwnerQueries.Space(space.id),
});
