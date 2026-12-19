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
  type WithTargetEntitlements,
} from '@template/db';
import type { Token, User } from '@template/db/generated/client/client';
import { isSuperadmin, type Permissions, permissionsOfUser } from '@template/permissions';
import { type BuiltOwners, createPermissions } from '@template/permissions/client';
import { type ActionRule, check } from '@template/permissions/rebac';
import { groupBy, keyBy } from 'lodash-es';
import { isTokenOwnerPresent } from '#/lib/context/fetchTokenContext';
import type { TokenWithRelations } from '#/lib/context/types';
import { activeUnexpiredTokenWhere } from '#/lib/permissions/admittedActors/fetchDelegateTokenIds';
import { delegateOwnerPermissions } from '#/lib/permissions/ownerPermissions';
import { installPermissionsFor } from '#/lib/permissions/userPermissions';
import { fetchMembershipsOfUsers } from '#/modules/user/services/find';

const nobody: Permissions = [];

/**
 * Batch-load candidate `User` and `Token` records (full memberships via `fetchMembershipsOfUsers`
 * and owner chains in one `hydrateMany`), memoize shared owner `Permissions` by object identity,
 * install sequentially through `installPermissionsFor` with one `BuiltOwners` map, and
 * root-confirm each candidate once with `check()` against the original hydrated record.
 */
export const fetchAndConfirmAdmittedActors = async ({
  model,
  hydratedRecord,
  actionOrRule,
  bridgeData,
  candidateUserIds,
  candidateTokenIds,
  includeSuperadmins,
  now,
}: {
  model: AccessorName;
  hydratedRecord: HydratedRecord;
  actionOrRule: ActionRule;
  bridgeData: Record<string, Record<string, unknown>[]>;
  candidateUserIds: ReadonlySet<string>;
  candidateTokenIds: ReadonlySet<string>;
  includeSuperadmins: boolean;
  now: Date;
}): Promise<{
  users: User[];
  tokens: TokenWithRelations[];
}> => {
  if (candidateUserIds.size === 0 && candidateTokenIds.size === 0) {
    return { users: [], tokens: [] };
  }

  const tokens =
    candidateTokenIds.size > 0
      ? ((await db.token.findMany({
          where: {
            ...activeUnexpiredTokenWhere(now),
            id: { in: [...candidateTokenIds] },
          },
          include: includeTargetEntitlements('Token'),
        })) as WithTargetEntitlements<Token>[])
      : [];
  const hydratedTokens = (tokens.length > 0
    ? await hydrateMany('token', tokens)
    : []) as unknown as TokenWithRelations[];
  const tokensWithPresentOwner = hydratedTokens.filter((token) => isTokenOwnerPresent(token));

  const allUserIds = new Set<string>(candidateUserIds);
  for (const token of tokensWithPresentOwner) {
    if (token.ownerModel === 'User' && token.userId) allUserIds.add(token.userId);
    if (token.ownerModel === 'Integration' && token.integration?.ownerModel === 'User') {
      if (token.integration.userId) allUserIds.add(token.integration.userId);
    }
  }

  const userIdsList = [...allUserIds];
  const [users, memberships] =
    userIdsList.length > 0
      ? await Promise.all([
          db.user.findMany({ where: { id: { in: userIdsList } } }),
          fetchMembershipsOfUsers(userIdsList),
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
    memoizeOwnerPermissions(separatedKey('User', userId), () =>
      Object.hasOwn(userById, userId)
        ? permissionsOfUser(
            userId,
            organizationUsersByUserId[userId] ?? [],
            spaceUsersByUserId[userId] ?? [],
          )
        : nobody,
    );

  const builtOwners: BuiltOwners = new Map();
  const confirmedUsers: User[] = [];
  const confirmedTokens: TokenWithRelations[] = [];

  for (const userId of [...candidateUserIds].sort()) {
    const user = userById[userId];
    if (!user) continue;
    if (!includeSuperadmins && isSuperadmin(user)) continue;
    const permix = createPermissions();
    await installPermissionsFor(
      permix,
      {
        user,
        token: null,
        organizationUsers: organizationUsersByUserId[userId] ?? [],
        spaceUsers: spaceUsersByUserId[userId] ?? [],
      },
      { builtOwners, userPermissions: permissionsForUserId(user.id) },
    );
    if (check(permix, model, hydratedRecord, actionOrRule, bridgeData)) {
      confirmedUsers.push(user);
    }
  }

  for (const token of [...tokensWithPresentOwner].sort((a, b) => a.id.localeCompare(b.id))) {
    const tokenUser =
      token.ownerModel === 'User' && token.userId ? (userById[token.userId] ?? null) : null;
    if (!includeSuperadmins && isSuperadmin(tokenUser)) continue;
    const permix = createPermissions();
    const ownerPermissions = delegateOwnerPermissions(
      token,
      permissionsForUserId,
      memoizeOwnerPermissions,
    );
    await installPermissionsFor(
      permix,
      {
        user: tokenUser,
        token,
        organizationUsers: tokenUser ? (organizationUsersByUserId[tokenUser.id] ?? []) : [],
        spaceUsers: tokenUser ? (spaceUsersByUserId[tokenUser.id] ?? []) : [],
      },
      { builtOwners, delegateOwnerPermissions: ownerPermissions },
    );
    if (check(permix, model, hydratedRecord, actionOrRule, bridgeData)) {
      confirmedTokens.push(token);
    }
  }

  return { users: confirmedUsers, tokens: confirmedTokens };
};
