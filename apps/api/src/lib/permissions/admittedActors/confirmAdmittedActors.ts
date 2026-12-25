/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import type { AccessorName, HydratedRecord } from '@template/db';
import type { Token, User } from '@template/db/generated/client/client';
import {
  ActorModel,
  actorFromRecordOmittingSensitiveFields,
  applyPermissions,
  type Permissions,
  permissionsOfUser,
} from '@template/permissions';
import { type BuiltOwners, createPermissions, type Permix } from '@template/permissions/client';
import { type ActionRule, check } from '@template/permissions/rebac';
import { sortBy } from 'es-toolkit';
import type { CandidateActorBatch } from '#/lib/permissions/admittedActors/fetchCandidateActorBatch';
import {
  narrowOwnerPermissionsToDelegate,
  permissionsOfDelegateOwner,
} from '#/lib/permissions/ownerPermissions';

export const confirmAdmittedActors = async ({
  model,
  hydratedRecord,
  actionOrRule,
  bridgeData,
  candidateUserIds,
  batch,
}: {
  model: AccessorName;
  hydratedRecord: HydratedRecord;
  actionOrRule: ActionRule;
  bridgeData: Record<string, Record<string, unknown>[]>;
  candidateUserIds: ReadonlySet<string>;
  batch: CandidateActorBatch;
}): Promise<{
  users: User[];
  tokens: Token[];
}> => {
  const {
    userById,
    organizationUsersByUserId,
    spaceUsersByUserId,
    tokensWithPresentOwner,
    tokenWithoutEntitlementsById,
  } = batch;

  const userPermissionsById = new Map<string, Permissions>();
  const ownerPermissionsCache = new Map<string, Permissions>();

  const permissionsForUserId = (userId: string): Permissions => {
    const cached = userPermissionsById.get(userId);
    if (cached) return cached;
    const built = Object.hasOwn(userById, userId)
      ? permissionsOfUser(
          userId,
          organizationUsersByUserId[userId] ?? [],
          spaceUsersByUserId[userId] ?? [],
        )
      : [];
    userPermissionsById.set(userId, built);
    return built;
  };

  const builtOwners: BuiltOwners = new Map();
  const permixOfCandidate = async (
    actorModel: ActorModel,
    actorRecord: Record<string, unknown>,
    permissions: Permissions,
  ): Promise<Permix> => {
    const permix = createPermissions();
    permix.setActor(actorFromRecordOmittingSensitiveFields(actorModel, actorRecord));
    await applyPermissions(permix, permissions, builtOwners);
    return permix;
  };

  const confirmedUsers: User[] = [];
  const confirmedTokens: Token[] = [];

  for (const userId of [...candidateUserIds].sort()) {
    const user = userById[userId];
    if (!user) continue;
    const permix = await permixOfCandidate(ActorModel.User, user, permissionsForUserId(user.id));
    if (check(permix, model, hydratedRecord, actionOrRule, bridgeData)) {
      confirmedUsers.push(user);
    }
  }

  for (const token of sortBy(tokensWithPresentOwner, [(item) => item.id])) {
    const ownerPermissions = permissionsOfDelegateOwner(
      token,
      permissionsForUserId,
      ownerPermissionsCache,
    );
    const permix = await permixOfCandidate(
      ActorModel.Token,
      token,
      narrowOwnerPermissionsToDelegate(token, ownerPermissions),
    );
    if (check(permix, model, hydratedRecord, actionOrRule, bridgeData)) {
      const tokenWithoutEntitlements = tokenWithoutEntitlementsById[token.id];
      if (tokenWithoutEntitlements) confirmedTokens.push(tokenWithoutEntitlements);
    }
  }

  return { users: confirmedUsers, tokens: confirmedTokens };
};
