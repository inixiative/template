/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { separatedKey } from '@inixiative/field-map';
import type { StoredEntitlement } from '@template/db';
import type {
  IntegrationOwnerModel,
  OrganizationUser,
  Role,
  SpaceUser,
  TokenOwnerModel,
} from '@template/db/generated/client/client';
import {
  delegate,
  entitlementEntriesOfHolder,
  organizationOwnerPermissions,
  type Permissions,
  permissionsOfUser,
  roleToStandardAction,
  schemaMap,
  spaceOwnerPermissions,
} from '@template/permissions';
import { findUserWithRelations } from '#/modules/user/services/find';

type PermissionsRow = {
  role?: Role | null;
  full?: boolean;
  targetEntitlements?: StoredEntitlement[] | null;
};

export type DelegatedRecord = {
  id?: string;
  ownerModel: TokenOwnerModel | IntegrationOwnerModel;
  userId: string | null;
  organizationId: string | null;
  spaceId: string | null;
  organizationUser?: OrganizationUser | null;
  spaceUser?: SpaceUser | null;
  integration?: (DelegatedRecord & PermissionsRow) | null;
};

const nobody: Permissions = [];

export const narrowOwnerPermissionsToDelegate = (
  delegated: PermissionsRow,
  owner: Permissions,
): Permissions =>
  delegate(schemaMap, owner, {
    full: delegated.full,
    ceiling: delegated.role ? roleToStandardAction(delegated.role) : undefined,
    entitlements: entitlementEntriesOfHolder(delegated),
  });

const leafUserIdOf = (delegated: DelegatedRecord): string | null => {
  if (delegated.ownerModel === 'User') return delegated.userId;
  if (delegated.ownerModel === 'Integration' && delegated.integration) {
    return leafUserIdOf(delegated.integration);
  }
  return null;
};

const uncachedBuild = (_key: string, build: () => Permissions): Permissions => build();

export const delegateOwnerPermissions = (
  delegated: DelegatedRecord,
  permissionsForUserId: (userId: string) => Permissions,
  memoize: (key: string, build: () => Permissions) => Permissions = uncachedBuild,
): Permissions => {
  const { organizationId, spaceId, userId, organizationUser, spaceUser, integration } = delegated;
  switch (delegated.ownerModel) {
    case 'User':
      return userId
        ? memoize(separatedKey('User', userId), () => permissionsForUserId(userId))
        : nobody;
    case 'OrganizationUser':
      return organizationUser
        ? memoize(
            separatedKey(
              'OrganizationUser',
              organizationUser.organizationId,
              organizationUser.userId,
            ),
            () => permissionsOfUser(null, [organizationUser], []),
          )
        : nobody;
    case 'SpaceUser':
      return spaceUser
        ? memoize(
            separatedKey(
              'SpaceUser',
              spaceUser.organizationId,
              spaceUser.spaceId,
              spaceUser.userId,
            ),
            () => permissionsOfUser(null, [], [spaceUser]),
          )
        : nobody;
    case 'Organization':
      return organizationId
        ? memoize(separatedKey('Organization', organizationId), () =>
            organizationOwnerPermissions(organizationId),
          )
        : nobody;
    case 'Space':
      return spaceId
        ? memoize(separatedKey('Space', spaceId), () => spaceOwnerPermissions(spaceId))
        : nobody;
    case 'Integration':
      if (!integration) return nobody;
      return integration.id
        ? memoize(separatedKey('Integration', integration.id), () =>
            narrowOwnerPermissionsToDelegate(
              integration,
              delegateOwnerPermissions(integration, permissionsForUserId, memoize),
            ),
          )
        : narrowOwnerPermissionsToDelegate(
            integration,
            delegateOwnerPermissions(integration, permissionsForUserId, memoize),
          );
  }
};

export const fetchPermissionsOfDelegateOwner = async (
  delegated: DelegatedRecord,
): Promise<Permissions> => {
  const userId = leafUserIdOf(delegated);
  const user = userId ? await findUserWithRelations(userId) : null;
  return delegateOwnerPermissions(delegated, (id) =>
    user && user.id === id
      ? permissionsOfUser(user.id, user.organizationUsers, user.spaceUsers)
      : nobody,
  );
};
