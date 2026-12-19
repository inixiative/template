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
import { fetchMembershipsWithMatchingEntitlements } from '#/modules/user/services/find';

const nobody: Permissions = [];

/**
 * Batch-load candidate `User` and `Token` records (full memberships via
 * `fetchMembershipsWithMatchingEntitlements` with target entitlements narrowed to
 * `matchingEntitlementWhere`, and full owner chains via one `hydrateMany`), memoize shared owner
 * `Permissions` by object identity, install sequentially with one `BuiltOwners` map, and
 * root-confirm each candidate once with `check()` against the original hydrated record. Returns
 * plain `User` and `Token` rows without entitlements or hydrated relations (never leaking narrowed
 * relation payloads as complete `TokenWithRelations`).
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

  const tokensWithMatchingEntitlements =
    candidateTokenIds.size > 0
      ? await db.token.findMany({
          where: { ...activeUnexpiredTokenWhere(now), id: { in: [...candidateTokenIds] } },
          ...(matchingEntitlementWhere
            ? { include: includeTargetEntitlements('Token', matchingEntitlementWhere) }
            : {}),
        })
      : [];
  const tokenWithoutEntitlementsById = keyBy(
    matchingEntitlementWhere
      ? tokensWithMatchingEntitlements.map((token) => omit(token, 'targetEntitlements'))
      : tokensWithMatchingEntitlements,
    'id',
  ) as Record<string, Token>;
  const hydratedTokens = (tokensWithMatchingEntitlements.length > 0
    ? await hydrateMany('token', tokensWithMatchingEntitlements)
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
          fetchMembershipsWithMatchingEntitlements(userIdsList, matchingEntitlementWhere),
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
      const tokenWithoutEntitlements = tokenWithoutEntitlementsById[token.id];
      if (tokenWithoutEntitlements) confirmedTokens.push(tokenWithoutEntitlements);
    }
  }

  return { users: confirmedUsers, tokens: confirmedTokens };
};
