/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { db, type Prisma } from '@template/db';
import type { EntitlementCandidate } from '@template/permissions/rebac';
import {
  collapseEntitlementCandidates,
  entitlementCandidatesWhere,
} from '#/lib/permissions/admittedActors/collapseEntitlementCandidates';
import {
  type ActorCandidateIds,
  activeTokenWhere,
} from '#/lib/permissions/admittedActors/discoverRequirementActors';

/**
 * Pass 2 batched entitlement discovery:
 * 1. Runs ONE batched `db.entitlement.findMany` over intact collapsed
 *    `(resource, actions, sourceModel, sourceId, sourcePath)` tuples.
 * 2. Collects every matched holder (`OrganizationUser`, `SpaceUser`, `Integration`, `Token`) and
 *    expands ONLY `full: true` delegates (capped delegates never inherit their owner's entitlements
 *    — their own entitlement rows already match query #1 directly).
 */
export const discoverEntitledActors = async (
  candidates: readonly EntitlementCandidate[],
  {
    wantUsers,
    wantTokens,
    now,
  }: {
    wantUsers: boolean;
    wantTokens: boolean;
    now: Date;
  },
): Promise<{ actors: ActorCandidateIds; matchedEntitlementRowCount: number }> => {
  const actors: ActorCandidateIds = { userIds: new Set(), tokenIds: new Set() };
  const tuples = collapseEntitlementCandidates(candidates);
  const where = entitlementCandidatesWhere(tuples);
  if (!where) return { actors, matchedEntitlementRowCount: 0 };

  const rows = await db.entitlement.findMany({
    where,
    select: {
      targetModel: true,
      targetTokenId: true,
      targetIntegrationId: true,
      targetOrganizationId: true,
      targetSpaceId: true,
      targetUserId: true,
    },
  });

  if (rows.length === 0) return { actors, matchedEntitlementRowCount: 0 };

  const memberUserIds = new Set<string>();
  const directIntegrationIds = new Set<string>();
  const orgUserKeys = new Map<string, { organizationId: string; userId: string }>();
  const spaceUserKeys = new Map<
    string,
    { organizationId: string; spaceId: string; userId: string }
  >();

  for (const row of rows) {
    switch (row.targetModel) {
      case 'Token':
        if (wantTokens && row.targetTokenId) actors.tokenIds.add(row.targetTokenId);
        break;
      case 'Integration':
        if (wantTokens && row.targetIntegrationId)
          directIntegrationIds.add(row.targetIntegrationId);
        break;
      case 'OrganizationUser':
        if (row.targetUserId) {
          memberUserIds.add(row.targetUserId);
          if (wantUsers) actors.userIds.add(row.targetUserId);
          if (wantTokens && row.targetOrganizationId) {
            orgUserKeys.set(`${row.targetOrganizationId}:${row.targetUserId}`, {
              organizationId: row.targetOrganizationId,
              userId: row.targetUserId,
            });
          }
        }
        break;
      case 'SpaceUser':
        if (row.targetUserId) {
          memberUserIds.add(row.targetUserId);
          if (wantUsers) actors.userIds.add(row.targetUserId);
          if (wantTokens && row.targetOrganizationId && row.targetSpaceId) {
            spaceUserKeys.set(
              `${row.targetOrganizationId}:${row.targetSpaceId}:${row.targetUserId}`,
              {
                organizationId: row.targetOrganizationId,
                spaceId: row.targetSpaceId,
                userId: row.targetUserId,
              },
            );
          }
        }
        break;
    }
  }

  if (wantTokens) {
    // Expand `full: true` delegates inheriting from entitled Users / OrganizationUsers / SpaceUsers / Integrations.
    // Capped delegates (`full: false`) never inherit entitlements; any direct entitlement on them matched above.
    const fullDelegateOwnerClauses: Prisma.IntegrationWhereInput[] = [];
    if (memberUserIds.size > 0) {
      fullDelegateOwnerClauses.push({
        ownerModel: 'User',
        userId: { in: [...memberUserIds] },
      });
    }
    for (const { organizationId, userId } of orgUserKeys.values()) {
      fullDelegateOwnerClauses.push({
        ownerModel: 'OrganizationUser',
        organizationId,
        userId,
      });
    }
    for (const { organizationId, spaceId, userId } of spaceUserKeys.values()) {
      fullDelegateOwnerClauses.push({
        ownerModel: 'SpaceUser',
        organizationId,
        spaceId,
        userId,
      });
    }

    const fullIntegrationIds = new Set<string>(directIntegrationIds);
    if (fullDelegateOwnerClauses.length > 0) {
      const inheritedIntegrations = await db.integration.findMany({
        where: { full: true, OR: fullDelegateOwnerClauses },
        select: { id: true },
      });
      for (const integration of inheritedIntegrations) fullIntegrationIds.add(integration.id);
    }

    const fullTokenOwnerClauses: Prisma.TokenWhereInput[] = [
      ...(fullDelegateOwnerClauses as Prisma.TokenWhereInput[]),
      ...(fullIntegrationIds.size > 0
        ? [{ ownerModel: 'Integration' as const, integrationId: { in: [...fullIntegrationIds] } }]
        : []),
    ];

    if (fullTokenOwnerClauses.length > 0) {
      const inheritedTokens = await db.token.findMany({
        where: {
          AND: [activeTokenWhere(now), { full: true }, { OR: fullTokenOwnerClauses }],
        },
        select: { id: true },
      });
      for (const token of inheritedTokens) actors.tokenIds.add(token.id);
    }
  }

  return { actors, matchedEntitlementRowCount: rows.length };
};
