/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { separatedKey } from '@inixiative/field-map';
import { db, type Prisma } from '@template/db';
import type { EntitlementTargetModel } from '@template/db/generated/client/enums';
import {
  type ActorCandidateIds,
  emptyActorCandidateIds,
} from '#/lib/permissions/admittedActors/actorCandidateIds';
import { fetchDelegateTokenIds } from '#/lib/permissions/admittedActors/fetchDelegateTokenIds';
import type { DelegateOwnerWhere } from '#/lib/permissions/admittedActors/staticGrantWhere';

type EntitlementTargetRow = {
  targetModel: EntitlementTargetModel;
  targetTokenId: string | null;
  targetIntegrationId: string | null;
  targetOrganizationId: string | null;
  targetSpaceId: string | null;
  targetUserId: string | null;
};

type EntitledTargetAccumulator = {
  includeUsers: boolean;
  includeTokens: boolean;
  candidateIds: ActorCandidateIds;
  memberUserIds: Set<string>;
  directIntegrationIds: Set<string>;
  memberOwnerWheres: Map<string, DelegateOwnerWhere>;
};

const collectMemberUser = (
  row: EntitlementTargetRow,
  accumulator: EntitledTargetAccumulator,
): void => {
  if (!row.targetUserId) return;
  if (accumulator.includeUsers) accumulator.candidateIds.userIds.add(row.targetUserId);
  if (accumulator.includeTokens) accumulator.memberUserIds.add(row.targetUserId);
};

const entitlementTargetByModel: Record<
  EntitlementTargetModel,
  {
    yieldsUsers: boolean;
    collect: (row: EntitlementTargetRow, accumulator: EntitledTargetAccumulator) => void;
  }
> = {
  Token: {
    yieldsUsers: false,
    collect: (row, accumulator) => {
      if (accumulator.includeTokens && row.targetTokenId) {
        accumulator.candidateIds.tokenIds.add(row.targetTokenId);
      }
    },
  },
  Integration: {
    yieldsUsers: false,
    collect: (row, accumulator) => {
      if (accumulator.includeTokens && row.targetIntegrationId) {
        accumulator.directIntegrationIds.add(row.targetIntegrationId);
      }
    },
  },
  OrganizationUser: {
    yieldsUsers: true,
    collect: (row, accumulator) => {
      collectMemberUser(row, accumulator);
      if (accumulator.includeTokens && row.targetOrganizationId && row.targetUserId) {
        const key = separatedKey('OrganizationUser', row.targetOrganizationId, row.targetUserId);
        accumulator.memberOwnerWheres.set(key, {
          ownerModel: 'OrganizationUser',
          organizationId: row.targetOrganizationId,
          userId: row.targetUserId,
        });
      }
    },
  },
  SpaceUser: {
    yieldsUsers: true,
    collect: (row, accumulator) => {
      collectMemberUser(row, accumulator);
      if (
        accumulator.includeTokens &&
        row.targetOrganizationId &&
        row.targetSpaceId &&
        row.targetUserId
      ) {
        const key = separatedKey(
          'SpaceUser',
          row.targetOrganizationId,
          row.targetSpaceId,
          row.targetUserId,
        );
        accumulator.memberOwnerWheres.set(key, {
          ownerModel: 'SpaceUser',
          organizationId: row.targetOrganizationId,
          spaceId: row.targetSpaceId,
          userId: row.targetUserId,
        });
      }
    },
  },
};

const USER_YIELDING_TARGET_MODELS: EntitlementTargetModel[] = (
  Object.entries(entitlementTargetByModel) as [EntitlementTargetModel, { yieldsUsers: boolean }][]
)
  .filter(([, entry]) => entry.yieldsUsers)
  .map(([model]) => model);

export const fetchEntitledActorCandidateIds = async (
  entitlementWhere: Prisma.EntitlementWhereInput | null,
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
  if (!entitlementWhere) return candidateIds;

  const where: Prisma.EntitlementWhereInput = includeTokens
    ? entitlementWhere
    : { AND: [entitlementWhere, { targetModel: { in: USER_YIELDING_TARGET_MODELS } }] };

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

  const accumulator: EntitledTargetAccumulator = {
    includeUsers,
    includeTokens,
    candidateIds,
    memberUserIds: new Set(),
    directIntegrationIds: new Set(),
    memberOwnerWheres: new Map(),
  };
  for (const row of rows) entitlementTargetByModel[row.targetModel].collect(row, accumulator);

  if (includeTokens) {
    const ownerWheres: DelegateOwnerWhere[] = [
      ...(accumulator.memberUserIds.size > 0
        ? [{ ownerModel: 'User' as const, userId: { in: [...accumulator.memberUserIds] } }]
        : []),
      ...accumulator.memberOwnerWheres.values(),
    ];
    const inheritedTokenIds = await fetchDelegateTokenIds(ownerWheres, {
      now,
      directIntegrationIds: accumulator.directIntegrationIds,
      fullOnly: true,
    });
    for (const tokenId of inheritedTokenIds) candidateIds.tokenIds.add(tokenId);
  }

  return candidateIds;
};
