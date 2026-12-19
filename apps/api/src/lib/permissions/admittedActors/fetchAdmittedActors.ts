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
import { omit } from 'lodash-es';
import { fetchAndConfirmAdmittedActors } from '#/lib/permissions/admittedActors/fetchAndConfirmAdmittedActors';
import {
  entitlementCandidateWhere,
  fetchEntitledActorCandidateIds,
} from '#/lib/permissions/admittedActors/fetchEntitledActorCandidateIds';
import { fetchRequirementActorCandidateIds } from '#/lib/permissions/admittedActors/fetchRequirementActorCandidateIds';

const MANAGED_ACTOR_BRIDGE_KEYS = [
  'actor:Acting',
  ...Object.values(ActorModel).map((model) => `actor:${model}`),
];

export type FetchAdmittedActorsOptions = {
  /** Which effective actor models to return (default: both `[ActorModel.User, ActorModel.Token]`). */
  actorModels?: readonly ActorModel[];
  /** Optional `bridgeData` fixed for both passes (e.g. `actor:Clock`). */
  bridgeData?: Record<string, Record<string, unknown>[]>;
  /** Include platform superadmins (default: `true`). */
  includeSuperadmins?: boolean;
};

export type AdmittedActorsResult = {
  users: User[];
  tokens: Token[];
};

const fixedNowOf = (bridgeData?: Record<string, Record<string, unknown>[]>): Date => {
  const clockNow = bridgeData?.['actor:Clock']?.[0]?.now;
  return clockNow instanceof Date ? clockNow : new Date();
};

/**
 * Two-pass reverse authorization lookup for one record:
 * 1. Hydrates `record` once, fixes `actor:Clock`, and runs `admittedActors` to derive the static
 *    `requirement` and `entitlementCandidates` superset.
 * 2. Batches not-deleted entitlement rows matching intact
 *    `(resource, actions, sourceModel, sourceId, sourcePath)` tuples, expands `full: true`
 *    delegates, loads full memberships (with target entitlements narrowed to the intact tuple
 *    predicate) and full hydrated owner chains in batches (`hydrateMany`), installs shared owners
 *    once into one sequential `BuiltOwners` map, and root-confirms each candidate actor once with
 *    `check()` against the original hydrated record.
 */
export const fetchAdmittedActors = async (
  model: AccessorName,
  record: HydratedRecord,
  actionOrRule: ActionRule,
  options?: FetchAdmittedActorsOptions,
): Promise<AdmittedActorsResult> => {
  const actorModels = options?.actorModels ?? [ActorModel.User, ActorModel.Token];
  const includeUsers = actorModels.includes(ActorModel.User);
  const includeTokens = actorModels.includes(ActorModel.Token);
  const includeSuperadmins = options?.includeSuperadmins ?? true;

  if (!includeUsers && !includeTokens) {
    return { users: [], tokens: [] };
  }

  return db.withoutDeleted(async () => {
    const now = fixedNowOf(options?.bridgeData);
    const fixedBridgeData: Record<string, Record<string, unknown>[]> = {
      ...omit(options?.bridgeData, MANAGED_ACTOR_BRIDGE_KEYS),
      'actor:Clock': [{ now }],
    };
    const reflectionBridgeData: Record<string, Record<string, unknown>[]> =
      includeUsers !== includeTokens
        ? {
            ...fixedBridgeData,
            'actor:Acting': [{ model: includeUsers ? ActorModel.User : ActorModel.Token }],
          }
        : fixedBridgeData;

    const hydratedRecord = await hydrate(model, record);
    const { requirement, entitlementCandidates } = admittedActors(
      model,
      hydratedRecord,
      actionOrRule,
      reflectionBridgeData,
    );
    const matchingEntitlementWhere =
      requirement === true ? null : entitlementCandidateWhere(entitlementCandidates);

    const [requirementActors, entitledActors] = await Promise.all([
      fetchRequirementActorCandidateIds(requirement, {
        includeUsers,
        includeTokens,
        includeSuperadmins,
        now,
      }),
      fetchEntitledActorCandidateIds(matchingEntitlementWhere, {
        includeUsers,
        includeTokens,
        now,
      }),
    ]);

    const candidateUserIds = new Set<string>(requirementActors.userIds);
    for (const id of entitledActors.userIds) candidateUserIds.add(id);

    const candidateTokenIds = new Set<string>(requirementActors.tokenIds);
    for (const id of entitledActors.tokenIds) candidateTokenIds.add(id);

    return fetchAndConfirmAdmittedActors({
      model,
      hydratedRecord,
      actionOrRule,
      bridgeData: fixedBridgeData,
      candidateUserIds,
      candidateTokenIds,
      matchingEntitlementWhere,
      includeSuperadmins,
      now,
    });
  });
};
