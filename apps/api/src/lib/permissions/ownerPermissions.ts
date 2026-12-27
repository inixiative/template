/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { separatedKey } from '@inixiative/field-map';
import type {
  OrganizationUserWithEntitlements,
  SpaceUserWithEntitlements,
  StoredEntitlement,
} from '@template/db';
import type {
  IntegrationOwnerModel,
  Role,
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
import { fetchUserWithRelations } from '#/lib/context/fetchUserWithRelations';

type PermissionsRow = {
  role?: Role | null;
  full?: boolean;
  targetEntitlements?: StoredEntitlement[] | null;
};

export type DelegateRecord = {
  id?: string;
  ownerModel: TokenOwnerModel | IntegrationOwnerModel;
  userId: string | null;
  organizationId: string | null;
  spaceId: string | null;
  organizationUser?: OrganizationUserWithEntitlements | null;
  spaceUser?: SpaceUserWithEntitlements | null;
  integration?: (DelegateRecord & PermissionsRow) | null;
};

type OwnerPermissionsDescriptor = {
  cacheKey: string | null;
  build: () => Permissions;
};

const nobody: Permissions = [];

export const narrowOwnerPermissionsToDelegate = (
  record: PermissionsRow,
  owner: Permissions,
): Permissions =>
  delegate(schemaMap, owner, {
    full: record.full,
    ceiling: record.role ? roleToStandardAction(record.role) : undefined,
    entitlements: entitlementEntriesOfHolder(record),
  });

const userOwnerIdByModel: Record<TokenOwnerModel, (record: DelegateRecord) => string | null> = {
  User: (record) => record.userId,
  OrganizationUser: () => null,
  SpaceUser: () => null,
  Organization: () => null,
  Space: () => null,
  Integration: (record) => (record.integration ? userOwnerIdOfDelegate(record.integration) : null),
};

export const userOwnerIdOfDelegate = (record: DelegateRecord): string | null =>
  userOwnerIdByModel[record.ownerModel](record);

const ownerDescriptorByModel: Record<
  TokenOwnerModel,
  (
    record: DelegateRecord,
    permissionsForUserId: (userId: string) => Permissions,
    cache?: Map<string, Permissions>,
  ) => OwnerPermissionsDescriptor | null
> = {
  User: ({ userId }, permissionsForUserId) =>
    userId
      ? { cacheKey: separatedKey('User', userId), build: () => permissionsForUserId(userId) }
      : null,
  OrganizationUser: ({ organizationUser }) =>
    organizationUser
      ? {
          cacheKey: separatedKey(
            'OrganizationUser',
            organizationUser.organizationId,
            organizationUser.userId,
          ),
          build: () => permissionsOfUser(null, [organizationUser], []),
        }
      : null,
  SpaceUser: ({ spaceUser }) =>
    spaceUser
      ? {
          cacheKey: separatedKey(
            'SpaceUser',
            spaceUser.organizationId,
            spaceUser.spaceId,
            spaceUser.userId,
          ),
          build: () => permissionsOfUser(null, [], [spaceUser]),
        }
      : null,
  Organization: ({ organizationId }) =>
    organizationId
      ? {
          cacheKey: separatedKey('Organization', organizationId),
          build: () => organizationOwnerPermissions(organizationId),
        }
      : null,
  Space: ({ spaceId }) =>
    spaceId
      ? {
          cacheKey: separatedKey('Space', spaceId),
          build: () => spaceOwnerPermissions(spaceId),
        }
      : null,
  Integration: ({ integration }, permissionsForUserId, cache) =>
    integration
      ? {
          cacheKey: integration.id ? separatedKey('Integration', integration.id) : null,
          build: () =>
            narrowOwnerPermissionsToDelegate(
              integration,
              permissionsOfDelegateOwner(integration, permissionsForUserId, cache),
            ),
        }
      : null,
};

export const permissionsOfDelegateOwner = (
  record: DelegateRecord,
  permissionsForUserId: (userId: string) => Permissions,
  cache?: Map<string, Permissions>,
): Permissions => {
  const descriptor = ownerDescriptorByModel[record.ownerModel](record, permissionsForUserId, cache);
  if (!descriptor) return nobody;
  if (!cache || !descriptor.cacheKey) return descriptor.build();
  const cached = cache.get(descriptor.cacheKey);
  if (cached) return cached;
  const built = descriptor.build();
  cache.set(descriptor.cacheKey, built);
  return built;
};

export const fetchPermissionsOfDelegateOwner = async (
  record: DelegateRecord,
): Promise<Permissions> => {
  const userId = userOwnerIdOfDelegate(record);
  const user = userId ? await fetchUserWithRelations(userId) : null;
  const userPermissions = user
    ? permissionsOfUser(user.id, user.organizationUsers, user.spaceUsers)
    : nobody;
  return permissionsOfDelegateOwner(record, () => userPermissions);
};
