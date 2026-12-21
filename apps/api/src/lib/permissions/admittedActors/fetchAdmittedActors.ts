/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { type AccessorName, db, type HydratedRecord, hydrate } from '@template/db';
import type { Token, User } from '@template/db/generated/client/client';
import { ActorModel } from '@template/permissions';
import { type ActionRule, admittedActors } from '@template/permissions/rebac';
import {
  ACTOR_ACTING_KEY,
  clockNowOf,
  defaultClockBridgeData,
  omitManagedActorBridgeData,
} from '@template/permissions/rebac/actorBridgeData';
import { grantFreeConditionOfActorRequirement } from '@template/permissions/rebac/actorRequirementParts';
import { activeUnexpiredTokenWhere } from '#/lib/permissions/admittedActors/activeUnexpiredTokenWhere';
import {
  type ActorCandidateIds,
  mergeActorCandidateIds,
} from '#/lib/permissions/admittedActors/actorCandidateIds';
import { confirmAdmittedActors } from '#/lib/permissions/admittedActors/confirmAdmittedActors';
import { entitlementCandidateWhere } from '#/lib/permissions/admittedActors/entitlementCandidateWhere';
import { fetchCandidateActorBatch } from '#/lib/permissions/admittedActors/fetchCandidateActorBatch';
import { fetchEntitledActorCandidateIds } from '#/lib/permissions/admittedActors/fetchEntitledActorCandidateIds';
import { fetchGrantFreeActorCandidateIds } from '#/lib/permissions/admittedActors/fetchGrantFreeActorCandidateIds';
import { fetchStaticGrantActorCandidateIds } from '#/lib/permissions/admittedActors/fetchStaticGrantActorCandidateIds';

export type FetchAdmittedActorsOptions = {
  actorModels?: readonly ActorModel[];
  bridgeData?: Record<string, Record<string, unknown>[]>;
};

export type AdmittedActorsResult = {
  users: User[];
  tokens: Token[];
};

const fetchAllActiveActorCandidateIds = async (
  includeUsers: boolean,
  includeTokens: boolean,
  now: Date,
): Promise<ActorCandidateIds> => {
  const [users, tokens] = await Promise.all([
    includeUsers ? db.user.findMany({ select: { id: true } }) : Promise.resolve([]),
    includeTokens
      ? db.token.findMany({ where: activeUnexpiredTokenWhere(now), select: { id: true } })
      : Promise.resolve([]),
  ]);
  return {
    userIds: new Set(users.map((row) => row.id)),
    tokenIds: new Set(tokens.map((row) => row.id)),
  };
};

export const fetchAdmittedActors = async (
  model: AccessorName,
  record: HydratedRecord,
  actionOrRule: ActionRule,
  options?: FetchAdmittedActorsOptions,
): Promise<AdmittedActorsResult> => {
  const actorModels = options?.actorModels ?? [ActorModel.User, ActorModel.Token];
  const includeUsers = actorModels.includes(ActorModel.User);
  const includeTokens = actorModels.includes(ActorModel.Token);

  if (!includeUsers && !includeTokens) return { users: [], tokens: [] };

  const now = clockNowOf(options?.bridgeData);
  const fixedBridgeData: Record<string, Record<string, unknown>[]> = {
    ...omitManagedActorBridgeData(options?.bridgeData),
    ...defaultClockBridgeData(now),
  };
  const reflectionBridgeData: Record<string, Record<string, unknown>[]> =
    includeUsers !== includeTokens
      ? {
          ...fixedBridgeData,
          [ACTOR_ACTING_KEY]: [{ model: includeUsers ? ActorModel.User : ActorModel.Token }],
        }
      : fixedBridgeData;

  const hydratedRecord = await hydrate(model, record);
  const { requirement, entitlementCandidates } = admittedActors(
    model,
    hydratedRecord,
    actionOrRule,
    reflectionBridgeData,
  );
  if (requirement === false) return { users: [], tokens: [] };
  const entitlementWhere =
    requirement === true ? null : entitlementCandidateWhere(entitlementCandidates);

  return db.withoutDeleted(async () => {
    const scope = { includeUsers, includeTokens, now };
    const candidateIds =
      requirement === true
        ? await fetchAllActiveActorCandidateIds(includeUsers, includeTokens, now)
        : mergeActorCandidateIds(
            ...(await Promise.all([
              fetchStaticGrantActorCandidateIds(requirement, scope),
              fetchGrantFreeActorCandidateIds(
                grantFreeConditionOfActorRequirement(requirement),
                scope,
              ),
              fetchEntitledActorCandidateIds(entitlementWhere, scope),
            ])),
          );

    if (candidateIds.userIds.size === 0 && candidateIds.tokenIds.size === 0) {
      return { users: [], tokens: [] };
    }

    const batch = await fetchCandidateActorBatch({
      candidateUserIds: candidateIds.userIds,
      candidateTokenIds: candidateIds.tokenIds,
      entitlementWhere,
      now,
    });
    return confirmAdmittedActors({
      model,
      hydratedRecord,
      actionOrRule,
      bridgeData: fixedBridgeData,
      candidateUserIds: candidateIds.userIds,
      batch,
    });
  });
};
