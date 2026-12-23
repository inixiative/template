/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { db, hydrateMany, includeTargetEntitlements, type Prisma } from '@template/db';
import type {
  Entitlement,
  OrganizationUser,
  SpaceUser,
  Token,
  User,
} from '@template/db/generated/client/client';
import { groupBy, keyBy, omit } from 'es-toolkit';
import { isTokenOwnerPresent } from '#/lib/context/fetchTokenContext';
import type { TokenWithRelations } from '#/lib/context/types';
import { activeUnexpiredTokenWhere } from '#/lib/permissions/admittedActors/activeUnexpiredTokenWhere';
import { userOwnerIdOfDelegate } from '#/lib/permissions/ownerPermissions';

export type CandidateActorBatch = {
  userById: Record<string, User>;
  organizationUsersByUserId: Record<
    string,
    (OrganizationUser & { targetEntitlements?: Entitlement[] })[]
  >;
  spaceUsersByUserId: Record<string, (SpaceUser & { targetEntitlements?: Entitlement[] })[]>;
  tokensWithPresentOwner: TokenWithRelations[];
  tokenWithoutEntitlementsById: Record<string, Token>;
};

export const fetchCandidateActorBatch = async ({
  candidateUserIds,
  candidateTokenIds,
  entitlementWhere,
  now,
}: {
  candidateUserIds: ReadonlySet<string>;
  candidateTokenIds: ReadonlySet<string>;
  entitlementWhere: Prisma.EntitlementWhereInput | null;
  now: Date;
}): Promise<CandidateActorBatch> => {
  // why: perf — narrow token targetEntitlements to Pass-1 tuples; stripped before returning Token[].
  const tokensWithMatchingEntitlements =
    candidateTokenIds.size > 0
      ? await db.token.findMany({
          where: { ...activeUnexpiredTokenWhere(now), id: { in: [...candidateTokenIds] } },
          ...(entitlementWhere
            ? { include: includeTargetEntitlements('Token', entitlementWhere) }
            : {}),
        })
      : [];

  const tokenWithoutEntitlementsById = keyBy(
    entitlementWhere
      ? tokensWithMatchingEntitlements.map(
          (token) =>
            omit(token as Record<string, unknown>, ['targetEntitlements']) as unknown as Token,
        )
      : tokensWithMatchingEntitlements,
    (item) => item.id,
  ) as Record<string, Token>;

  const hydratedTokens = (tokensWithMatchingEntitlements.length > 0
    ? await hydrateMany('token', tokensWithMatchingEntitlements)
    : []) as unknown as TokenWithRelations[];
  const tokensWithPresentOwner = hydratedTokens.filter((token) => isTokenOwnerPresent(token));

  const allUserIds = new Set<string>(candidateUserIds);
  for (const token of tokensWithPresentOwner) {
    const userOwnerId = userOwnerIdOfDelegate(token);
    if (userOwnerId) allUserIds.add(userOwnerId);
  }

  const userIdsList = [...allUserIds];
  // why: perf — narrow membership targetEntitlements to Pass-1 tuples to avoid unrelated grant overfetch.
  const [users, organizationUsers, spaceUsers]: [
    User[],
    (OrganizationUser & { targetEntitlements?: Entitlement[] })[],
    (SpaceUser & { targetEntitlements?: Entitlement[] })[],
  ] =
    userIdsList.length > 0
      ? await Promise.all([
          db.user.findMany({ where: { id: { in: userIdsList } } }),
          db.organizationUser.findMany({
            where: { userId: { in: userIdsList }, organization: {} },
            ...(entitlementWhere
              ? { include: includeTargetEntitlements('OrganizationUser', entitlementWhere) }
              : {}),
          }),
          db.spaceUser.findMany({
            where: { userId: { in: userIdsList }, space: {} },
            ...(entitlementWhere
              ? { include: includeTargetEntitlements('SpaceUser', entitlementWhere) }
              : {}),
          }),
        ])
      : [[], [], []];

  return {
    userById: keyBy(users, (item) => item.id),
    organizationUsersByUserId: groupBy(organizationUsers, (item) => item.userId),
    spaceUsersByUserId: groupBy(spaceUsers, (item) => item.userId),
    tokensWithPresentOwner,
    tokenWithoutEntitlementsById,
  };
};
