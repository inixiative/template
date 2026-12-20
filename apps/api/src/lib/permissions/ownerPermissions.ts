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
  createPermissions,
  delegate,
  entitlementEntriesOfHolder,
  organizationOwnerPermissions,
  type Permissions,
  type Permix,
  permissionEntryForOrganizationRole,
  permissionEntryForSpaceRole,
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

export type OwnerScope = {
  ownerModel: ArtifactOwnerModel;
  userId?: string | null;
  organizationId?: string | null;
  spaceId?: string | null;
};

/**
 * Isolated actorless Permix representing a tenancy's own access ceiling without break-glass
 * ownership (`admin` for Organization/Space, `own` for User, tenant `viewer` + seat `operate`
 * for OrganizationUser/SpaceUser).
 */
export const fetchBindingOwnerPermix = async (owner: OwnerScope): Promise<Permix> => {
  const permix = createPermissions();
  switch (owner.ownerModel) {
    case 'User':
      applyPermissions(permix, permissionsOfUser(owner.userId ?? null, [], []));
      return permix;
    case 'Organization':
      applyPermissions(
        permix,
        narrowOwnerPermissionsToDelegate(
          { role: 'admin' },
          organizationOwnerPermissions(owner.organizationId!),
        ),
      );
      return permix;
    case 'Space':
      applyPermissions(
        permix,
        narrowOwnerPermissionsToDelegate({ role: 'admin' }, spaceOwnerPermissions(owner.spaceId!)),
      );
      return permix;
    case 'OrganizationUser': {
      const seat = await db.organizationUser.findUnique({
        where: {
          organizationId_userId: {
            organizationId: owner.organizationId!,
            userId: owner.userId!,
          },
        },
        select: { id: true },
      });
      if (!seat) throw makeError({ status: 404, message: 'OrganizationUser not found' });
      applyPermissions(permix, [
        {
          entries: [
            permissionEntryForOrganizationRole('viewer', owner.organizationId!),
            { resource: 'db:OrganizationUser', id: seat.id, actions: { operate: true } },
          ],
        },
      ]);
      return permix;
    }
    case 'SpaceUser': {
      const seat = await db.spaceUser.findUnique({
        where: {
          organizationId_spaceId_userId: {
            organizationId: owner.organizationId!,
            spaceId: owner.spaceId!,
            userId: owner.userId!,
          },
        },
        select: { id: true },
      });
      if (!seat) throw makeError({ status: 404, message: 'SpaceUser not found' });
      applyPermissions(permix, [
        {
          entries: [
            permissionEntryForSpaceRole('viewer', owner.spaceId!),
            { resource: 'db:SpaceUser', id: seat.id, actions: { operate: true } },
          ],
        },
      ]);
      return permix;
    }
  }
};
