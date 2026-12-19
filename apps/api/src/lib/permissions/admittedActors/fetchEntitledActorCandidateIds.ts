/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { separatedKey } from '@inixiative/field-map';
import { db, type Prisma } from '@template/db';
import { EntitlementResourceModel } from '@template/db/generated/client/enums';
import { accessorOfResource, toModelName } from '@template/db/utils/modelNames';
import type { EntitlementCandidate } from '@template/permissions/rebac';
import {
  type DelegateOwnerClause,
  fetchDelegateTokenIds,
} from '#/lib/permissions/admittedActors/fetchDelegateTokenIds';
import type { ActorCandidateIds } from '#/lib/permissions/admittedActors/fetchRequirementActorCandidateIds';

const ENTITLEMENT_RESOURCE_MODELS = new Set<string>(Object.values(EntitlementResourceModel));

const entitlementResourceModelOf = (resource: string): EntitlementResourceModel | null => {
  const modelName = toModelName(accessorOfResource(resource));
  return ENTITLEMENT_RESOURCE_MODELS.has(modelName)
    ? (modelName as EntitlementResourceModel)
    : null;
};

/**
 * Collapse `admittedActors` `entitlementCandidates` into one Prisma `where` matching deduplicated
 * intact `(resource, actions, sourceModel, sourceId, sourcePath)` tuples. Never splits `sourceId`
 * and `sourcePath` across independent lists.
 */
const entitlementSourcesWhere = (
  candidates: readonly EntitlementCandidate[],
): Prisma.EntitlementWhereInput | null => {
  const bySourceKey = new Map<
    string,
    {
      resource: EntitlementResourceModel;
      actions: Set<string>;
      sourceModel: EntitlementResourceModel;
      sourceId: string;
      sourcePath: string | null;
    }
  >();

  for (const candidate of candidates) {
    const resource = entitlementResourceModelOf(candidate.resource);
    if (!resource || candidate.actions.length === 0) continue;

    for (const anchor of candidate.anchors) {
      const sourceModel = entitlementResourceModelOf(anchor.resource);
      if (!sourceModel) continue;
      const sourcePath = anchor.path ?? null;
      const key = separatedKey(
        resource,
        sourceModel,
        JSON.stringify(anchor.id),
        sourcePath === null ? 'N' : `P:${sourcePath}`,
      );
      let entry = bySourceKey.get(key);
      if (!entry) {
        entry = {
          resource,
          actions: new Set(),
          sourceModel,
          sourceId: anchor.id,
          sourcePath,
        };
        bySourceKey.set(key, entry);
      }
      for (const action of candidate.actions) entry.actions.add(action);
    }
  }

  if (bySourceKey.size === 0) return null;
  return {
    OR: [...bySourceKey.values()].map(
      ({ resource, actions, sourceModel, sourceId, sourcePath }) => ({
        resource,
        actions: { hasSome: [...actions] },
        sourceModel,
        sourceId,
        sourcePath,
      }),
    ),
  };
};

/**
 * Fetch candidate `User` and `Token` IDs holding matching entitlement rows (in one batched
 * `db.entitlement.findMany`) and expand ONLY `full: true` delegates (capped delegates never
 * inherit their owner's entitlements — their own entitlement rows already match query #1).
 */
export const fetchEntitledActorCandidateIds = async (
  candidates: readonly EntitlementCandidate[],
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
  const candidateIds: ActorCandidateIds = { userIds: new Set(), tokenIds: new Set() };
  const where = entitlementSourcesWhere(candidates);
  if (!where) return candidateIds;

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
  if (rows.length === 0) return candidateIds;

  const memberUserIds = new Set<string>();
  const directIntegrationIds = new Set<string>();
  const organizationUserKeys = new Map<string, { organizationId: string; userId: string }>();
  const spaceUserKeys = new Map<
    string,
    { organizationId: string; spaceId: string; userId: string }
  >();

  for (const row of rows) {
    switch (row.targetModel) {
      case 'Token':
        if (includeTokens && row.targetTokenId) candidateIds.tokenIds.add(row.targetTokenId);
        break;
      case 'Integration':
        if (includeTokens && row.targetIntegrationId) {
          directIntegrationIds.add(row.targetIntegrationId);
        }
        break;
      case 'OrganizationUser':
        if (row.targetUserId) {
          if (includeUsers) candidateIds.userIds.add(row.targetUserId);
          if (includeTokens) {
            memberUserIds.add(row.targetUserId);
            if (row.targetOrganizationId) {
              organizationUserKeys.set(separatedKey(row.targetOrganizationId, row.targetUserId), {
                organizationId: row.targetOrganizationId,
                userId: row.targetUserId,
              });
            }
          }
        }
        break;
      case 'SpaceUser':
        if (row.targetUserId) {
          if (includeUsers) candidateIds.userIds.add(row.targetUserId);
          if (includeTokens) {
            memberUserIds.add(row.targetUserId);
            if (row.targetOrganizationId && row.targetSpaceId) {
              spaceUserKeys.set(
                separatedKey(row.targetOrganizationId, row.targetSpaceId, row.targetUserId),
                {
                  organizationId: row.targetOrganizationId,
                  spaceId: row.targetSpaceId,
                  userId: row.targetUserId,
                },
              );
            }
          }
        }
        break;
      default: {
        const exhaustive: never = row.targetModel;
        throw new Error(`Unhandled entitlement targetModel: ${String(exhaustive)}`);
      }
    }
  }

  if (includeTokens) {
    const ownerClauses: DelegateOwnerClause[] = [];
    if (memberUserIds.size > 0) {
      ownerClauses.push({ ownerModel: 'User', userId: { in: [...memberUserIds] } });
    }
    for (const { organizationId, userId } of organizationUserKeys.values()) {
      ownerClauses.push({ ownerModel: 'OrganizationUser', organizationId, userId });
    }
    for (const { organizationId, spaceId, userId } of spaceUserKeys.values()) {
      ownerClauses.push({ ownerModel: 'SpaceUser', organizationId, spaceId, userId });
    }

    const inheritedTokenIds = await fetchDelegateTokenIds(ownerClauses, {
      now,
      seedIntegrationIds: directIntegrationIds,
      fullOnly: true,
    });
    for (const tokenId of inheritedTokenIds) candidateIds.tokenIds.add(tokenId);
  }

  return candidateIds;
};
