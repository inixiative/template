/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type { Role } from '@template/db/generated/client/enums';
import type { ActorRequirement } from '@template/permissions/rebac';
import {
  type ActorCandidateIds,
  emptyActorCandidateIds,
} from '#/lib/permissions/admittedActors/actorCandidateIds';
import { fetchDelegateTokenIds } from '#/lib/permissions/admittedActors/fetchDelegateTokenIds';
import {
  addGrantRoles,
  collectGrantRolesByOwnerModel,
  ownerWheresForStaticGrants,
} from '#/lib/permissions/admittedActors/staticGrantWhere';

export const fetchStaticGrantActorCandidateIds = async (
  requirement: ActorRequirement,
  {
    includeUsers,
    includeTokens,
    now,
  }: {
    includeUsers: boolean;
    includeTokens: boolean;
    now: Date;
  },
): Promise<ActorCandidateIds> => {
  const candidateIds = emptyActorCandidateIds();
  const rolesByOwnerModel = collectGrantRolesByOwnerModel(requirement);
  const {
    User: directUserGrantRoles,
    Organization: organizationGrantRoles,
    Space: spaceGrantRoles,
  } = rolesByOwnerModel;

  const [organizationUserRows, spaceUserRows] = await Promise.all([
    organizationGrantRoles.size > 0
      ? db.organizationUser.findMany({
          where: {
            organization: {},
            user: {},
            OR: [...organizationGrantRoles.entries()].map(([organizationId, roles]) => ({
              organizationId,
              role: { in: [...roles] },
            })),
          },
          select: { organizationId: true, userId: true },
        })
      : Promise.resolve([]),
    spaceGrantRoles.size > 0
      ? db.spaceUser.findMany({
          where: {
            space: { organization: {} },
            user: {},
            OR: [...spaceGrantRoles.entries()].map(([spaceId, roles]) => ({
              spaceId,
              role: { in: [...roles] },
            })),
          },
          select: { organizationId: true, spaceId: true, userId: true },
        })
      : Promise.resolve([]),
  ]);

  const effectiveUserGrantRoles = new Map<string, Set<Role>>();
  for (const [userId, roles] of directUserGrantRoles) {
    addGrantRoles(effectiveUserGrantRoles, userId, roles);
  }
  for (const row of organizationUserRows) {
    const roles = organizationGrantRoles.get(row.organizationId);
    if (roles) addGrantRoles(effectiveUserGrantRoles, row.userId, roles);
  }
  for (const row of spaceUserRows) {
    const roles = spaceGrantRoles.get(row.spaceId);
    if (roles) addGrantRoles(effectiveUserGrantRoles, row.userId, roles);
  }

  if (includeUsers) {
    for (const userId of effectiveUserGrantRoles.keys()) candidateIds.userIds.add(userId);
  }

  if (includeTokens) {
    const ownerWheres = ownerWheresForStaticGrants(
      { ...rolesByOwnerModel, User: effectiveUserGrantRoles },
      organizationUserRows,
      spaceUserRows,
    );
    if (ownerWheres.length > 0) {
      const allRolesNeeded = new Set<Role>();
      for (const roleMap of Object.values(rolesByOwnerModel)) {
        for (const roles of roleMap.values()) {
          for (const role of roles) allRolesNeeded.add(role);
        }
      }
      const tokenIds = await fetchDelegateTokenIds(ownerWheres, {
        now,
        integrationTokenRoles: allRolesNeeded,
      });
      for (const tokenId of tokenIds) candidateIds.tokenIds.add(tokenId);
    }
  }

  return candidateIds;
};
