/**
 * @atlas
 * @kind service
 * @partOf feature:users
 * @uses infrastructure:prisma, primitive:caching
 */
import type { UserWithRelations } from '@template/db';
import {
  cacheKey,
  db,
  fetchCachedRecordWithTargetEntitlements,
  fetchThroughCache,
  includeTargetEntitlements,
  type OrganizationUserWithEntitlements,
  type Prisma,
  type SpaceUserWithEntitlements,
} from '@template/db';
import type { Organization, Space, User } from '@template/db/generated/client/client';
import { Role } from '@template/db/generated/client/enums';
import { compact, uniqBy } from 'lodash-es';

const USER_CACHE_TTL = 60 * 10 + 6; // 10.1 minutes

export const findUserByEmail = async (email: string): Promise<User | null> => {
  return fetchThroughCache<User | null>(
    cacheKey('User', { email }),
    () => db.user.findFirst({ where: { email } }),
    USER_CACHE_TTL,
  );
};

const organizationUsersOf = (userId: string): Promise<OrganizationUserWithEntitlements[]> =>
  fetchThroughCache(
    cacheKey('user', userId, ['organizationUsers']),
    () =>
      db.withoutDeleted(() =>
        db.organizationUser.findMany({
          where: { userId, organization: {} },
          include: includeTargetEntitlements('OrganizationUser'),
        }),
      ),
    USER_CACHE_TTL,
  );

const spaceUsersOf = (userId: string): Promise<SpaceUserWithEntitlements[]> =>
  fetchThroughCache(
    cacheKey('user', userId, ['spaceUsers']),
    () =>
      db.withoutDeleted(() =>
        db.spaceUser.findMany({
          where: { userId, space: { organization: {} } },
          include: includeTargetEntitlements('SpaceUser'),
        }),
      ),
    USER_CACHE_TTL,
  );

/**
 * Batch-load every not-deleted `OrganizationUser` and `SpaceUser` for `userIds`.
 * When `entitlementWhere` is `undefined`, loads full target entitlements; when `null`, skips
 * target entitlement loading (attaches `[]`); when a `Prisma.EntitlementWhereInput`, transfers
 * only matching target entitlement rows while preserving every membership row intact.
 */
export const fetchMembershipsOfUsers = async (
  userIds: readonly string[],
  entitlementWhere?: Prisma.EntitlementWhereInput | null,
): Promise<{
  organizationUsers: OrganizationUserWithEntitlements[];
  spaceUsers: SpaceUserWithEntitlements[];
}> => {
  if (userIds.length === 0) return { organizationUsers: [], spaceUsers: [] };
  const ids = [...userIds];
  return db.withoutDeleted(async () => {
    if (entitlementWhere === null) {
      const [organizationUsers, spaceUsers] = await Promise.all([
        db.organizationUser.findMany({ where: { userId: { in: ids }, organization: {} } }),
        db.spaceUser.findMany({ where: { userId: { in: ids }, space: { organization: {} } } }),
      ]);
      return {
        organizationUsers: organizationUsers.map((row) => ({ ...row, targetEntitlements: [] })),
        spaceUsers: spaceUsers.map((row) => ({ ...row, targetEntitlements: [] })),
      };
    }
    const [organizationUsers, spaceUsers] = await Promise.all([
      db.organizationUser.findMany({
        where: { userId: { in: ids }, organization: {} },
        include: includeTargetEntitlements('OrganizationUser', entitlementWhere),
      }) as Promise<OrganizationUserWithEntitlements[]>,
      db.spaceUser.findMany({
        where: { userId: { in: ids }, space: { organization: {} } },
        include: includeTargetEntitlements('SpaceUser', entitlementWhere),
      }) as Promise<SpaceUserWithEntitlements[]>,
    ]);
    return { organizationUsers, spaceUsers };
  });
};

const spacesOfOrganization = (organizationId: string): Promise<Space[]> =>
  fetchThroughCache(
    cacheKey('organization', organizationId, ['spaces']),
    () => db.space.findMany({ where: { organizationId } }),
    USER_CACHE_TTL,
  );

export const findUserWithRelations = async (userId: string): Promise<UserWithRelations | null> => {
  const user = await fetchCachedRecordWithTargetEntitlements<User>('user', userId, USER_CACHE_TTL);
  if (!user) return null;

  const [organizationUsers, spaceUsers] = await Promise.all([
    organizationUsersOf(userId),
    spaceUsersOf(userId),
  ]);
  const ownedOrganizationIds = organizationUsers
    .filter((organizationUser) => organizationUser.role === Role.owner)
    .map((organizationUser) => organizationUser.organizationId);

  const [organizations, memberSpaces, ownedSpaces] = await Promise.all([
    Promise.all(
      organizationUsers.map((organizationUser) =>
        fetchCachedRecordWithTargetEntitlements<Organization>(
          'organization',
          organizationUser.organizationId,
          USER_CACHE_TTL,
        ),
      ),
    ),
    Promise.all(
      spaceUsers.map((spaceUser) =>
        fetchCachedRecordWithTargetEntitlements<Space>('space', spaceUser.spaceId, USER_CACHE_TTL),
      ),
    ),
    Promise.all(ownedOrganizationIds.map(spacesOfOrganization)),
  ]);

  return {
    ...user,
    organizationUsers,
    organizations: compact(organizations),
    spaceUsers,
    spaces: uniqBy(compact([...memberSpaces, ...ownedSpaces.flat()]), 'id'),
  };
};
