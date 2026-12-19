/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { type AccessorName, db, type HydratedRecord, hydrate } from '@template/db';
import type { User } from '@template/db/generated/client/client';
import { type ActionRule, admittedActors } from '@template/permissions/rebac';
import type { TokenWithRelations } from '#/lib/context/types';
import {
  type ConfirmationMetrics,
  confirmAdmittedActors,
} from '#/lib/permissions/admittedActors/confirmAdmittedActors';
import { discoverEntitledActors } from '#/lib/permissions/admittedActors/discoverEntitledActors';
import { discoverRequirementActors } from '#/lib/permissions/admittedActors/discoverRequirementActors';

export type AdmittedActorKind = 'User' | 'Token';

export type FetchAdmittedActorsOptions = {
  /** Which effective actor kinds to return (default: both `['User', 'Token']`). */
  actorKinds?: readonly AdmittedActorKind[];
  /** Optional `bridgeData` fixed for both passes (e.g. `actor:Clock`). */
  bridgeData?: Record<string, Record<string, unknown>[]>;
  /** Include platform superadmins (default: `true`). */
  includeSuperadmins?: boolean;
  /** Set `true` when `record` is already hydrated via `hydrate` / `hydrateMany`. */
  hydrated?: boolean;
};

export type AdmittedActorsResult = {
  users: User[];
  tokens: TokenWithRelations[];
  metrics: ConfirmationMetrics & {
    entitlementCandidateCount: number;
    matchedEntitlementRowCount: number;
  };
};

const fixedNowOf = (bridgeData?: Record<string, Record<string, unknown>[]>): Date => {
  const clockNow = bridgeData?.['actor:Clock']?.[0]?.now;
  return clockNow instanceof Date ? clockNow : new Date();
};

/**
 * Two-pass reverse authorization lookup for one record:
 * 1. Hydrates `record` once, fixes `actor:Clock`, and runs `admittedActors` to derive the static
 *    `requirement` and `entitlementCandidates` superset.
 * 2. Batches active matching entitlement tuples (intact `(resource, actions, sourceModel, sourceId, sourcePath)`),
 *    expands `full: true` delegates, loads full memberships and hydrated owner chains in batches
 *    (`hydrateMany`), installs shared owners once into one sequential `BuiltOwners` map, and
 *    root-confirms each candidate actor once with `check()` against the original hydrated subject.
 */
export const fetchAdmittedActors = async (
  model: AccessorName,
  record: HydratedRecord,
  actionOrRule: ActionRule,
  options?: FetchAdmittedActorsOptions,
): Promise<AdmittedActorsResult> => {
  const actorKinds = options?.actorKinds ?? ['User', 'Token'];
  const wantUsers = actorKinds.includes('User');
  const wantTokens = actorKinds.includes('Token');
  const includeSuperadmins = options?.includeSuperadmins ?? true;

  if (!wantUsers && !wantTokens) {
    return {
      users: [],
      tokens: [],
      metrics: {
        entitlementCandidateCount: 0,
        matchedEntitlementRowCount: 0,
        candidateUserCount: 0,
        candidateTokenCount: 0,
        confirmedUserCount: 0,
        confirmedTokenCount: 0,
        uniqueOwnersBuilt: 0,
      },
    };
  }

  return db.withoutDeleted(async () => {
    const now = fixedNowOf(options?.bridgeData);
    const fixedBridgeData: Record<string, Record<string, unknown>[]> = {
      ...options?.bridgeData,
      'actor:Clock': [{ now }],
    };
    const pass1BridgeData: Record<string, Record<string, unknown>[]> =
      wantUsers !== wantTokens
        ? { ...fixedBridgeData, 'actor:Acting': [{ model: wantUsers ? 'User' : 'Token' }] }
        : fixedBridgeData;

    const hydratedRecord = options?.hydrated ? record : await hydrate(model, record);
    const { requirement, entitlementCandidates } = admittedActors(
      model,
      hydratedRecord,
      actionOrRule,
      pass1BridgeData,
    );

    const [requirementActors, entitledResult] = await Promise.all([
      discoverRequirementActors(requirement, {
        wantUsers,
        wantTokens,
        includeSuperadmins,
        now,
      }),
      requirement === true || entitlementCandidates.length === 0
        ? Promise.resolve({
            actors: { userIds: new Set<string>(), tokenIds: new Set<string>() },
            matchedEntitlementRowCount: 0,
          })
        : discoverEntitledActors(entitlementCandidates, {
            wantUsers,
            wantTokens,
            now,
          }),
    ]);

    const candidateUserIds = new Set<string>(requirementActors.userIds);
    for (const id of entitledResult.actors.userIds) candidateUserIds.add(id);

    const candidateTokenIds = new Set<string>(requirementActors.tokenIds);
    for (const id of entitledResult.actors.tokenIds) candidateTokenIds.add(id);

    const confirmed = await confirmAdmittedActors({
      model,
      hydratedRecord,
      actionOrRule,
      checkBridgeData: fixedBridgeData,
      candidateUserIds,
      candidateTokenIds,
      now,
    });

    return {
      users: confirmed.users,
      tokens: confirmed.tokens,
      metrics: {
        entitlementCandidateCount: entitlementCandidates.length,
        matchedEntitlementRowCount: entitledResult.matchedEntitlementRowCount,
        ...confirmed.metrics,
      },
    };
  });
};
