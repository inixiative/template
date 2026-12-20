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
import { db } from '@template/db';
import type {
  ArtifactOwnerModel,
  IntegrationOwnerModel,
  Role,
  TokenOwnerModel,
} from '@template/db/generated/client/client';
import {
  applyPermissions,
  bindingOwnerPermissions,
  createPermissions,
  delegate,
  entitlementEntriesOfHolder,
  organizationOwnerPermissions,
  type Permissions,
  type Permix,
  permissionsOfUser,
  roleToStandardAction,
  schemaMap,
  spaceOwnerPermissions,
} from '@template/permissions';
import { makeError } from '#/lib/errors';
import { findUserWithRelations } from '#/modules/user/services/find';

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
  const user = userId ? await findUserWithRelations(userId) : null;
  const userPermissions = user
    ? permissionsOfUser(user.id, user.organizationUsers, user.spaceUsers)
    : nobody;
  return permissionsOfDelegateOwner(record, () => userPermissions);
};

export type BindingOwner = {
  ownerModel: ArtifactOwnerModel;
  userId?: string | null;
  organizationId?: string | null;
  spaceId?: string | null;
};

const requireOwnerKey = (value: string | null | undefined, field: string): string => {
  if (!value) throw makeError({ status: 422, message: `Missing ${field} for binding owner` });
  return value;
};

export const fetchBindingOwnerPermixOrThrow = async (owner: BindingOwner): Promise<Permix> => {
  const permix = createPermissions();
  switch (owner.ownerModel) {
    case 'User':
      applyPermissions(
        permix,
        bindingOwnerPermissions({
          ownerModel: 'User',
          userId: requireOwnerKey(owner.userId, 'userId'),
        }),
      );
      return permix;
    case 'Organization':
      applyPermissions(
        permix,
        bindingOwnerPermissions({
          ownerModel: 'Organization',
          organizationId: requireOwnerKey(owner.organizationId, 'organizationId'),
        }),
      );
      return permix;
    case 'Space':
      applyPermissions(
        permix,
        bindingOwnerPermissions({
          ownerModel: 'Space',
          spaceId: requireOwnerKey(owner.spaceId, 'spaceId'),
        }),
      );
      return permix;
    case 'OrganizationUser': {
      const organizationId = requireOwnerKey(owner.organizationId, 'organizationId');
      const userId = requireOwnerKey(owner.userId, 'userId');
      const seat = await db.organizationUser.findUnique({
        where: { organizationId_userId: { organizationId, userId } },
        select: { id: true },
      });
      if (!seat) throw makeError({ status: 404, message: 'OrganizationUser not found' });
      applyPermissions(
        permix,
        bindingOwnerPermissions({
          ownerModel: 'OrganizationUser',
          organizationId,
          seatId: seat.id,
        }),
      );
      return permix;
    }
    case 'SpaceUser': {
      const organizationId = requireOwnerKey(owner.organizationId, 'organizationId');
      const spaceId = requireOwnerKey(owner.spaceId, 'spaceId');
      const userId = requireOwnerKey(owner.userId, 'userId');
      const seat = await db.spaceUser.findUnique({
        where: { organizationId_spaceId_userId: { organizationId, spaceId, userId } },
        select: { id: true },
      });
      if (!seat) throw makeError({ status: 404, message: 'SpaceUser not found' });
      applyPermissions(
        permix,
        bindingOwnerPermissions({
          ownerModel: 'SpaceUser',
          spaceId,
          seatId: seat.id,
        }),
      );
      return permix;
    }
  }
};
