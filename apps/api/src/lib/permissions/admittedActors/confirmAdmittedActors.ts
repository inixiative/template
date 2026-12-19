/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { separatedKey } from '@inixiative/field-map';
import {
  type AccessorName,
  db,
  type HydratedRecord,
  hydrateMany,
  includeTargetEntitlements,
  type OrganizationUserWithEntitlements,
  type SpaceUserWithEntitlements,
  type WithTargetEntitlements,
} from '@template/db';
import type { Integration, Token, User } from '@template/db/generated/client/client';
import {
  ActorModel,
  actorFromRecordOmittingSensitiveFields,
  installPermissions,
  isSuperadmin,
  organizationOwnerPermissions,
  type Permissions,
  permissionsOfUser,
  spaceOwnerPermissions,
} from '@template/permissions';
import { type BuiltOwners, createPermissions } from '@template/permissions/client';
import { type ActionRule, check } from '@template/permissions/rebac';
import { ownerIsPresent } from '#/lib/context/fetchTokenContext';
import type { TokenWithRelations } from '#/lib/context/types';
import { activeTokenWhere } from '#/lib/permissions/admittedActors/discoverRequirementActors';
import { narrowOwnerPermissionsToDelegate } from '#/lib/permissions/ownerPermissions';

const nobody: Permissions = [];

type HydratedIntegration = WithTargetEntitlements<Integration> & {
  organizationUser?: OrganizationUserWithEntitlements | null;
  spaceUser?: SpaceUserWithEntitlements | null;
};

type HydratedToken = WithTargetEntitlements<Token> & {
  user?: User | null;
  organizationUser?: OrganizationUserWithEntitlements | null;
  spaceUser?: SpaceUserWithEntitlements | null;
  integration?: HydratedIntegration | null;
};

export type ConfirmationMetrics = {
  candidateUserCount: number;
  candidateTokenCount: number;
  confirmedUserCount: number;
  confirmedTokenCount: number;
  uniqueOwnersBuilt: number;
};

/**
 * Batch-load every candidate `User` and `Token` (with full memberships and hydrated owner chains
 * via `hydrateMany`), deduplicate shared owner `Permissions` objects across the batch, install
 * sequentially into one shared `BuiltOwners` map, and root-confirm each distinct candidate ONCE
 * against the original hydrated subject with `check()`.
 */
export const confirmAdmittedActors = async ({
  model,
  hydratedRecord,
  actionOrRule,
  checkBridgeData,
  candidateUserIds,
  candidateTokenIds,
  now,
}: {
  model: AccessorName;
  hydratedRecord: HydratedRecord;
  actionOrRule: ActionRule;
  checkBridgeData: Record<string, Record<string, unknown>[]>;
  candidateUserIds: ReadonlySet<string>;
  candidateTokenIds: ReadonlySet<string>;
  now: Date;
}): Promise<{
  users: User[];
  tokens: TokenWithRelations[];
  metrics: ConfirmationMetrics;
}> => {
  if (candidateUserIds.size === 0 && candidateTokenIds.size === 0) {
    return {
      users: [],
      tokens: [],
      metrics: {
        candidateUserCount: 0,
        candidateTokenCount: 0,
        confirmedUserCount: 0,
        confirmedTokenCount: 0,
        uniqueOwnersBuilt: 0,
      },
    };
  }

  // 1. Batch-load active candidate Tokens and hydrate their owner chains in ONE `hydrateMany` call.
  const rawTokens =
    candidateTokenIds.size > 0
      ? ((await db.token.findMany({
          where: {
            ...activeTokenWhere(now),
            id: { in: [...candidateTokenIds] },
          },
          include: includeTargetEntitlements('Token'),
        })) as WithTargetEntitlements<Token>[])
      : [];
  const hydratedTokens = (rawTokens.length > 0
    ? await hydrateMany('token', rawTokens)
    : []) as unknown as HydratedToken[];
  const liveTokens = hydratedTokens.filter((token) =>
    ownerIsPresent(token as unknown as HydratedRecord & Token),
  );

  // 2. Collect every unique User ID needed across candidate Users, User-owned Tokens, and User-owned Integrations.
  const allUserIds = new Set<string>(candidateUserIds);
  for (const token of liveTokens) {
    if (token.ownerModel === 'User' && token.userId) allUserIds.add(token.userId);
    if (token.ownerModel === 'Integration' && token.integration?.ownerModel === 'User') {
      if (token.integration.userId) allUserIds.add(token.integration.userId);
    }
  }

  // 3. Batch-load all unique Users and their FULL active memberships + entitlements in 3 queries total.
  const [loadedUsers, loadedOrgUsers, loadedSpaceUsers] =
    allUserIds.size > 0
      ? await Promise.all([
          db.user.findMany({ where: { id: { in: [...allUserIds] } } }),
          db.organizationUser.findMany({
            where: { userId: { in: [...allUserIds] }, organization: {} },
            include: includeTargetEntitlements('OrganizationUser'),
          }) as Promise<OrganizationUserWithEntitlements[]>,
          db.spaceUser.findMany({
            where: { userId: { in: [...allUserIds] }, space: { organization: {} } },
            include: includeTargetEntitlements('SpaceUser'),
          }) as Promise<SpaceUserWithEntitlements[]>,
        ])
      : [[], [], []];

  const userById = new Map<string, User>();
  for (const user of loadedUsers) userById.set(user.id, user);

  const orgUsersByUserId = new Map<string, OrganizationUserWithEntitlements[]>();
  for (const seat of loadedOrgUsers) {
    const list = orgUsersByUserId.get(seat.userId);
    if (list) list.push(seat);
    else orgUsersByUserId.set(seat.userId, [seat]);
  }

  const spaceUsersByUserId = new Map<string, SpaceUserWithEntitlements[]>();
  for (const seat of loadedSpaceUsers) {
    const list = spaceUsersByUserId.get(seat.userId);
    if (list) list.push(seat);
    else spaceUsersByUserId.set(seat.userId, [seat]);
  }

  // 4. Memoize shared owner `Permissions` by object identity so `BuiltOwners` installs each shared owner ONCE.
  const sharedUserPerms = new Map<string, Permissions>();
  const sharedOrgOwnerPerms = new Map<string, Permissions>();
  const sharedSpaceOwnerPerms = new Map<string, Permissions>();
  const sharedOrgUserPerms = new Map<string, Permissions>();
  const sharedSpaceUserPerms = new Map<string, Permissions>();
  const sharedIntegrationPerms = new Map<string, Permissions>();

  const permissionsForUserId = (userId: string): Permissions => {
    let perms = sharedUserPerms.get(userId);
    if (!perms) {
      perms = userById.has(userId)
        ? permissionsOfUser(
            userId,
            orgUsersByUserId.get(userId) ?? [],
            spaceUsersByUserId.get(userId) ?? [],
          )
        : nobody;
      sharedUserPerms.set(userId, perms);
    }
    return perms;
  };

  const permissionsForOrgOwner = (organizationId: string): Permissions => {
    let perms = sharedOrgOwnerPerms.get(organizationId);
    if (!perms) {
      perms = organizationOwnerPermissions(organizationId);
      sharedOrgOwnerPerms.set(organizationId, perms);
    }
    return perms;
  };

  const permissionsForSpaceOwner = (spaceId: string): Permissions => {
    let perms = sharedSpaceOwnerPerms.get(spaceId);
    if (!perms) {
      perms = spaceOwnerPermissions(spaceId);
      sharedSpaceOwnerPerms.set(spaceId, perms);
    }
    return perms;
  };

  const permissionsForOrgUser = (seat: OrganizationUserWithEntitlements): Permissions => {
    const key = separatedKey(seat.organizationId, seat.userId);
    let perms = sharedOrgUserPerms.get(key);
    if (!perms) {
      perms = permissionsOfUser(null, [seat], []);
      sharedOrgUserPerms.set(key, perms);
    }
    return perms;
  };

  const permissionsForSpaceUser = (seat: SpaceUserWithEntitlements): Permissions => {
    const key = separatedKey(seat.organizationId, seat.spaceId, seat.userId);
    let perms = sharedSpaceUserPerms.get(key);
    if (!perms) {
      perms = permissionsOfUser(null, [], [seat]);
      sharedSpaceUserPerms.set(key, perms);
    }
    return perms;
  };

  const permissionsForDelegateOwner = (
    delegated: Pick<
      HydratedToken | HydratedIntegration,
      'ownerModel' | 'userId' | 'organizationId' | 'spaceId' | 'organizationUser' | 'spaceUser'
    > & { integration?: HydratedIntegration | null },
  ): Permissions => {
    switch (delegated.ownerModel) {
      case 'User':
        return delegated.userId ? permissionsForUserId(delegated.userId) : nobody;
      case 'OrganizationUser':
        return delegated.organizationUser
          ? permissionsForOrgUser(delegated.organizationUser)
          : nobody;
      case 'SpaceUser':
        return delegated.spaceUser ? permissionsForSpaceUser(delegated.spaceUser) : nobody;
      case 'Organization':
        return delegated.organizationId ? permissionsForOrgOwner(delegated.organizationId) : nobody;
      case 'Space':
        return delegated.spaceId ? permissionsForSpaceOwner(delegated.spaceId) : nobody;
      case 'Integration': {
        const integration = delegated.integration;
        if (!integration) return nobody;
        let perms = sharedIntegrationPerms.get(integration.id);
        if (!perms) {
          perms = narrowOwnerPermissionsToDelegate(
            integration,
            permissionsForDelegateOwner(integration),
          );
          sharedIntegrationPerms.set(integration.id, perms);
        }
        return perms;
      }
    }
  };

  // 5. Sequentially install into one shared `BuiltOwners` map and root-confirm each candidate ONCE via `check()`.
  const builtOwners: BuiltOwners = new Map();
  const confirmedUsers: User[] = [];
  const confirmedTokens: TokenWithRelations[] = [];

  for (const userId of [...candidateUserIds].sort()) {
    const user = userById.get(userId);
    if (!user) continue;
    const permix = createPermissions();
    permix.setActor(actorFromRecordOmittingSensitiveFields(ActorModel.User, user));
    permix.setSuperadmin(isSuperadmin(user));
    await installPermissions(permix, permissionsForUserId(user.id), builtOwners);
    if (check(permix, model, hydratedRecord, actionOrRule, checkBridgeData)) {
      confirmedUsers.push(user);
    }
  }

  for (const token of [...liveTokens].sort((a, b) => a.id.localeCompare(b.id))) {
    const tokenUser =
      token.ownerModel === 'User' && token.userId ? (userById.get(token.userId) ?? null) : null;
    const permix = createPermissions();
    permix.setActor(actorFromRecordOmittingSensitiveFields(ActorModel.Token, token));
    permix.setSuperadmin(isSuperadmin(tokenUser));
    const ownerPerms = permissionsForDelegateOwner(token);
    await installPermissions(
      permix,
      narrowOwnerPermissionsToDelegate(token, ownerPerms),
      builtOwners,
    );
    if (check(permix, model, hydratedRecord, actionOrRule, checkBridgeData)) {
      confirmedTokens.push(token as unknown as TokenWithRelations);
    }
  }

  return {
    users: confirmedUsers,
    tokens: confirmedTokens,
    metrics: {
      candidateUserCount: candidateUserIds.size,
      candidateTokenCount: candidateTokenIds.size,
      confirmedUserCount: confirmedUsers.length,
      confirmedTokenCount: confirmedTokens.length,
      uniqueOwnersBuilt: builtOwners.size,
    },
  };
};
