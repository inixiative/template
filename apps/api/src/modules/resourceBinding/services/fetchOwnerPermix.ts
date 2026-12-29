/**
 * @atlas
 * @kind service
 * @partOf feature:files, primitive:authz
 * @uses infrastructure:prisma
 */
import {
  db,
  includeTargetEntitlements,
  type OrganizationUserWithEntitlements,
  type SpaceUserWithEntitlements,
} from '@template/db';
import { applyPermissions, type Permissions, permissionsOfUser } from '@template/permissions';
import { type BuiltOwners, createPermissions, type Permix } from '@template/permissions/client';
import { groupBy, uniq } from 'es-toolkit';
import {
  type DelegateRecord,
  permissionsOfDelegateOwner,
} from '#/lib/permissions/ownerPermissions';
import { artifactOwner, type OwnedArtifact } from '#/modules/artifact/services/artifactOwner';

export type OwnerMemberships = {
  organizationUsers: OrganizationUserWithEntitlements[];
  spaceUsers: SpaceUserWithEntitlements[];
};

export const ownerMapKey = (owner: OwnedArtifact): string => {
  const { ownerModel, ownerId } = artifactOwner(owner);
  return `${ownerModel}:${ownerId}`;
};

export const fetchOwnerPermixMap = async (
  owners: OwnedArtifact[],
  options?: {
    overrideUserMemberships?: Map<string, OwnerMemberships>;
    overrideOrgUsers?: Map<string, OrganizationUserWithEntitlements>;
    overrideSpaceUsers?: Map<string, SpaceUserWithEntitlements>;
  },
): Promise<Map<string, Permix>> => {
  const uniqueOwners = new Map<string, OwnedArtifact>();
  for (const owner of owners) uniqueOwners.set(ownerMapKey(owner), owner);
  if (uniqueOwners.size === 0) return new Map();

  const list = [...uniqueOwners.values()];
  const userIds = uniq(
    list
      .filter(
        (o) =>
          o.ownerModel === 'User' && o.userId && !options?.overrideUserMemberships?.has(o.userId),
      )
      .map((o) => o.userId!),
  );
  const orgUserKeys = list.filter(
    (o) =>
      o.ownerModel === 'OrganizationUser' &&
      o.organizationId &&
      o.userId &&
      !options?.overrideOrgUsers?.has(`${o.organizationId}:${o.userId}`),
  );
  const spaceUserKeys = list.filter(
    (o) =>
      o.ownerModel === 'SpaceUser' &&
      o.organizationId &&
      o.spaceId &&
      o.userId &&
      !options?.overrideSpaceUsers?.has(`${o.organizationId}:${o.spaceId}:${o.userId}`),
  );

  const [userOrgUsers, userSpaceUsers, seatOrgUsers, seatSpaceUsers] = await db.withoutDeleted(() =>
    Promise.all([
      userIds.length > 0
        ? db.organizationUser.findMany({
            where: { userId: { in: userIds }, organization: {} },
            include: includeTargetEntitlements('OrganizationUser'),
          })
        : Promise.resolve([] as OrganizationUserWithEntitlements[]),
      userIds.length > 0
        ? db.spaceUser.findMany({
            where: { userId: { in: userIds }, space: {} },
            include: includeTargetEntitlements('SpaceUser'),
          })
        : Promise.resolve([] as SpaceUserWithEntitlements[]),
      orgUserKeys.length > 0
        ? db.organizationUser.findMany({
            where: {
              OR: orgUserKeys.map((o) => ({
                organizationId: o.organizationId!,
                userId: o.userId!,
              })),
              organization: {},
            },
            include: includeTargetEntitlements('OrganizationUser'),
          })
        : Promise.resolve([] as OrganizationUserWithEntitlements[]),
      spaceUserKeys.length > 0
        ? db.spaceUser.findMany({
            where: {
              OR: spaceUserKeys.map((o) => ({
                organizationId: o.organizationId!,
                spaceId: o.spaceId!,
                userId: o.userId!,
              })),
              space: {},
            },
            include: includeTargetEntitlements('SpaceUser'),
          })
        : Promise.resolve([] as SpaceUserWithEntitlements[]),
    ]),
  );

  const orgUsersByUserId = groupBy(userOrgUsers, (row) => row.userId);
  const spaceUsersByUserId = groupBy(userSpaceUsers, (row) => row.userId);
  const orgUserByKey = new Map(
    seatOrgUsers.map((row) => [`${row.organizationId}:${row.userId}`, row]),
  );
  const spaceUserByKey = new Map(
    seatSpaceUsers.map((row) => [`${row.organizationId}:${row.spaceId}:${row.userId}`, row]),
  );

  const permissionsForUserId = (userId: string): Permissions => {
    const override = options?.overrideUserMemberships?.get(userId);
    if (override) {
      return permissionsOfUser(userId, override.organizationUsers, override.spaceUsers);
    }
    return permissionsOfUser(
      userId,
      orgUsersByUserId[userId] ?? [],
      spaceUsersByUserId[userId] ?? [],
    );
  };

  const cache = new Map<string, Permissions>();
  const builtOwners: BuiltOwners = new Map();
  const result = new Map<string, Permix>();

  for (const [key, owner] of uniqueOwners) {
    const delegateRecord: DelegateRecord = {
      ownerModel: owner.ownerModel,
      userId: owner.userId,
      organizationId: owner.organizationId,
      spaceId: owner.spaceId,
      organizationUser:
        owner.ownerModel === 'OrganizationUser'
          ? (options?.overrideOrgUsers?.get(`${owner.organizationId}:${owner.userId}`) ??
            orgUserByKey.get(`${owner.organizationId}:${owner.userId}`) ??
            null)
          : null,
      spaceUser:
        owner.ownerModel === 'SpaceUser'
          ? (options?.overrideSpaceUsers?.get(
              `${owner.organizationId}:${owner.spaceId}:${owner.userId}`,
            ) ??
            spaceUserByKey.get(`${owner.organizationId}:${owner.spaceId}:${owner.userId}`) ??
            null)
          : null,
    };
    const permissions = permissionsOfDelegateOwner(delegateRecord, permissionsForUserId, cache);
    const permix = createPermissions();
    await applyPermissions(permix, permissions, builtOwners);
    result.set(key, permix);
  }

  return result;
};

export const fetchOwnerPermix = async (owner: OwnedArtifact): Promise<Permix> => {
  const map = await fetchOwnerPermixMap([owner]);
  return map.get(ownerMapKey(owner))!;
};
