/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma, feature:users
 */
import { separatedKey } from '@inixiative/field-map';
import {
  type AccessorName,
  db,
  type HydratedRecord,
  hydrateMany,
  includeTargetEntitlements,
  type Prisma,
  type WithTargetEntitlements,
} from '@template/db';
import type { Token, User } from '@template/db/generated/client/client';
import {
  installPermissions,
  isSuperadmin,
  type Permissions,
  permissionsOfUser,
} from '@template/permissions';
import { type BuiltOwners, createPermissions } from '@template/permissions/client';
import { type ActionRule, check } from '@template/permissions/rebac';
import { groupBy, keyBy, omit } from 'lodash-es';
import { isTokenOwnerPresent } from '#/lib/context/fetchTokenContext';
import type { TokenWithRelations } from '#/lib/context/types';
import { activeUnexpiredTokenWhere } from '#/lib/permissions/admittedActors/fetchDelegateTokenIds';
import {
  delegateOwnerPermissions,
  leafUserIdOf,
  narrowOwnerPermissionsToDelegate,
} from '#/lib/permissions/ownerPermissions';
import { resetPermixForActor } from '#/lib/permissions/userPermissions';
import { fetchMembershipsOfUsers } from '#/modules/user/services/find';

const nobody: Permissions = [];

const fetchCandidateTokensWithMatchingEntitlements = async (
  candidateTokenIds: ReadonlySet<string>,
  now: Date,
  matchingEntitlementWhere: Prisma.EntitlementWhereInput | null,
): Promise<{
  tokensForHydration: WithTargetEntitlements<Token>[];
  baseTokenById: Record<string, Token>;
}> => {
  if (candidateTokenIds.size === 0) {
    return { tokensForHydration: [], baseTokenById: {} };
  }
  const where: Prisma.TokenWhereInput = {
    ...activeUnexpiredTokenWhere(now),
    id: { in: [...candidateTokenIds] },
  };
  if (matchingEntitlementWhere === null) {
    const baseTokens = await db.token.findMany({ where });
    return {
      tokensForHydration: baseTokens.map((token) => ({ ...token, targetEntitlements: [] })),
      baseTokenById: keyBy(baseTokens, 'id'),
    };
  }
  const tokensWithMatchingEntitlements = (await db.token.findMany({
    where,
    include: includeTargetEntitlements('Token', matchingEntitlementWhere),
  })) as WithTargetEntitlements<Token>[];
  const baseTokens: Token[] = tokensWithMatchingEntitlements.map((token) =>
    omit(token, 'targetEntitlements'),
  );
  return {
    tokensForHydration: tokensWithMatchingEntitlements,
    baseTokenById: keyBy(baseTokens, 'id'),
  };
};

/**
 * Batch-load candidate `User` and `Token` records (full memberships via `fetchMembershipsOfUsers`
 * with target entitlements narrowed to `matchingEntitlementWhere`, and full owner chains via one
 * `hydrateMany`), memoize shared owner `Permissions` by object identity, install sequentially with
 * one `BuiltOwners` map, and root-confirm each candidate once with `check()` against the original
 * hydrated record. Returns clean base `User` and `Token` rows (never leaking pruned relation
 * payloads as complete `TokenWithRelations`).
 */
export const fetchAndConfirmAdmittedActors = async ({
  model,
  hydratedRecord,
  actionOrRule,
  bridgeData,
  candidateUserIds,
  candidateTokenIds,
  matchingEntitlementWhere,
  includeSuperadmins,
  now,
}: {
  model: AccessorName;
  hydratedRecord: HydratedRecord;
  actionOrRule: ActionRule;
  bridgeData: Record<string, Record<string, unknown>[]>;
  candidateUserIds: ReadonlySet<string>;
  candidateTokenIds: ReadonlySet<string>;
  matchingEntitlementWhere: Prisma.EntitlementWhereInput | null;
  includeSuperadmins: boolean;
  now: Date;
}): Promise<{
  users: User[];
  tokens: Token[];
}> => {
  if (candidateUserIds.size === 0 && candidateTokenIds.size === 0) {
    return { users: [], tokens: [] };
  }

  const { tokensForHydration, baseTokenById } = await fetchCandidateTokensWithMatchingEntitlements(
    candidateTokenIds,
    now,
    matchingEntitlementWhere,
  );
  const hydratedTokens = (tokensForHydration.length > 0
    ? await hydrateMany('token', tokensForHydration)
    : []) as unknown as TokenWithRelations[];
  const tokensWithPresentOwner = hydratedTokens.filter((token) => isTokenOwnerPresent(token));

  const allUserIds = new Set<string>(candidateUserIds);
  for (const token of tokensWithPresentOwner) {
    const leafUserId = leafUserIdOf(token);
    if (leafUserId) allUserIds.add(leafUserId);
  }

  const userIdsList = [...allUserIds];
  const [users, memberships] =
    userIdsList.length > 0
      ? await Promise.all([
          db.user.findMany({ where: { id: { in: userIdsList } } }),
          fetchMembershipsOfUsers(userIdsList, matchingEntitlementWhere),
        ])
      : [[], { organizationUsers: [], spaceUsers: [] }];

  const userById = keyBy(users, 'id');
  const organizationUsersByUserId = groupBy(memberships.organizationUsers, 'userId');
  const spaceUsersByUserId = groupBy(memberships.spaceUsers, 'userId');

  const ownerPermissionsCache = new Map<string, Permissions>();
  const memoizeOwnerPermissions = (key: string, build: () => Permissions): Permissions => {
    const existing = ownerPermissionsCache.get(key);
    if (existing) return existing;
    const built = build();
    ownerPermissionsCache.set(key, built);
    return built;
  };

  const permissionsForUserId = (userId: string): Permissions =>
    Object.hasOwn(userById, userId)
      ? permissionsOfUser(
          userId,
          organizationUsersByUserId[userId] ?? [],
          spaceUsersByUserId[userId] ?? [],
        )
      : nobody;

  const builtOwners: BuiltOwners = new Map();
  const confirmedUsers: User[] = [];
  const confirmedTokens: Token[] = [];

  for (const userId of [...candidateUserIds].sort()) {
    const user = userById[userId];
    if (!user) continue;
    if (!includeSuperadmins && isSuperadmin(user)) continue;
    const permix = createPermissions();
    await resetPermixForActor(permix, { user, token: null });
    const userPermissions = memoizeOwnerPermissions(separatedKey('User', user.id), () =>
      permissionsForUserId(user.id),
    );
    await installPermissions(permix, userPermissions, builtOwners);
    if (check(permix, model, hydratedRecord, actionOrRule, bridgeData)) {
      confirmedUsers.push(user);
    }
  }

  for (const token of [...tokensWithPresentOwner].sort((a, b) => a.id.localeCompare(b.id))) {
    const tokenUser =
      token.ownerModel === 'User' && token.userId ? (userById[token.userId] ?? null) : null;
    if (!includeSuperadmins && isSuperadmin(tokenUser)) continue;
    const permix = createPermissions();
    await resetPermixForActor(permix, { user: tokenUser, token });
    const ownerPermissions = delegateOwnerPermissions(
      token,
      permissionsForUserId,
      memoizeOwnerPermissions,
    );
    await installPermissions(
      permix,
      narrowOwnerPermissionsToDelegate(token, ownerPermissions),
      builtOwners,
    );
    if (check(permix, model, hydratedRecord, actionOrRule, bridgeData)) {
      const baseToken = baseTokenById[token.id];
      if (baseToken) confirmedTokens.push(baseToken);
    }
  }

  return { users: confirmedUsers, tokens: confirmedTokens };
};
