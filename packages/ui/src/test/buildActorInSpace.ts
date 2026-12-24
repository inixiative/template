/**
 * @atlas
 * @kind factory
 * @partOf primitive:ui
 * @uses primitive:testFactories
 */
import { buildSpace, buildSpaceUser } from '@template/db/test';
import { baseRecordFields } from '@template/ui/test/baseRecordFields';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { pick } from 'es-toolkit';

type OrganizationRole = Parameters<typeof buildActorInOrganization>[0];
type SpaceRole = NonNullable<Parameters<typeof buildSpaceUser>[0]>['role'];

export const buildActorInSpace = async (roles: {
  organization?: OrganizationRole;
  space?: SpaceRole;
}) => {
  const { organizationId, me } = await buildActorInOrganization(roles.organization ?? 'viewer');
  const { entity: space } = await buildSpace({
    organizationId,
    logoUrl: null,
    primaryColor: null,
  });
  me.spaces = [
    pick(space.__serialize(), [
      ...baseRecordFields,
      'name',
      'slug',
      'organizationId',
      'logoUrl',
      'primaryColor',
    ]),
  ];
  if (!roles.space) return { me, organizationId, spaceId: space.id };

  const { entity: spaceUser } = await buildSpaceUser({
    role: roles.space,
    organizationId,
    spaceId: space.id,
    userId: me.id,
  });
  me.spaceUsers = [
    {
      ...pick(spaceUser.__serialize(), [
        ...baseRecordFields,
        'userId',
        'organizationId',
        'spaceId',
        'role',
      ]),
      targetEntitlements: [],
    },
  ];
  return { me, organizationId, spaceId: space.id };
};
