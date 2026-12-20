/**
 * @atlas
 * @kind service
 * @partOf primitive:authz, primitive:requestContext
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
  type SpaceUserWithEntitlements,
} from '@template/db';
import type { Organization, Space, User } from '@template/db/generated/client/client';
import { Role } from '@template/db/generated/client/enums';
import { compact, uniqBy } from 'lodash-es';

const USER_CACHE_TTL = 60 * 10 + 6; // 10.1 minutes

export const fetchUserByEmail = async (email: string): Promise<User | null> => {
  return fetchThroughCache<User | null>(
    cacheKey('User', { email }),
    () => db.user.findFirst({ where: { email } }),
    USER_CACHE_TTL,
  );
};

const fetchOrganizationUsersOf = (userId: string): Promise<OrganizationUserWithEntitlements[]> =>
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

const fetchSpaceUsersOf = (userId: string): Promise<SpaceUserWithEntitlements[]> =>
  fetchThroughCache(
    cacheKey('user', userId, ['spaceUsers']),
    () =>
      db.withoutDeleted(() =>
        db.spaceUser.findMany({
          where: { userId, space: {} },
          include: includeTargetEntitlements('SpaceUser'),
        }),
      ),
    USER_CACHE_TTL,
  );

const fetchSpacesOfOrganization = (organizationId: string): Promise<Space[]> =>
  fetchThroughCache(
    cacheKey('organization', organizationId, ['spaces']),
    () => db.space.findMany({ where: { organizationId } }),
    USER_CACHE_TTL,
  );

export const fetchUserWithRelations = async (userId: string): Promise<UserWithRelations | null> => {
  const user = await fetchCachedRecordWithTargetEntitlements<User>('user', userId, USER_CACHE_TTL);
  if (!user) return null;

  const [organizationUsers, spaceUsers] = await Promise.all([
    fetchOrganizationUsersOf(userId),
    fetchSpaceUsersOf(userId),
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
    Promise.all(ownedOrganizationIds.map(fetchSpacesOfOrganization)),
  ]);

  return {
    ...user,
    organizationUsers,
    organizations: compact(organizations),
    spaceUsers,
    spaces: uniqBy(compact([...memberSpaces, ...ownedSpaces.flat()]), 'id'),
  };
};
