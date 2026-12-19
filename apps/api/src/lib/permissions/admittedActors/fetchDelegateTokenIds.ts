/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { db, type Prisma } from '@template/db';
import type { Role } from '@template/db/generated/client/enums';

export type ActorCandidateIds = {
  userIds: Set<string>;
  tokenIds: Set<string>;
};

export const activeUnexpiredTokenWhere = (now: Date): Prisma.TokenWhereInput => ({
  isActive: true,
  OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
});

export const delegateAccessWhere = (roles: readonly Role[]): Prisma.IntegrationWhereInput =>
  roles.length === 0 ? { full: true } : { OR: [{ full: true }, { role: { in: [...roles] } }] };

/**
 * Expand delegate owner clauses through `Integration` and `Token` in at most two batched queries
 * (`integration.findMany` + `token.findMany`), respecting `full: true` / role ceilings and
 * active unexpired tokens.
 */
export const fetchDelegateTokenIds = async (
  ownerClauses: readonly Prisma.IntegrationWhereInput[],
  {
    now,
    seedIntegrationIds = [],
    integrationTokenRoles = [],
    fullOnly = false,
  }: {
    now: Date;
    seedIntegrationIds?: Iterable<string>;
    integrationTokenRoles?: readonly Role[];
    fullOnly?: boolean;
  },
): Promise<string[]> => {
  const integrationIds = new Set<string>(seedIntegrationIds);
  if (ownerClauses.length > 0) {
    const integrationWhere: Prisma.IntegrationWhereInput = fullOnly
      ? { full: true, OR: [...ownerClauses] }
      : { OR: [...ownerClauses] };
    const integrations = await db.integration.findMany({
      where: integrationWhere,
      select: { id: true },
    });
    for (const integration of integrations) integrationIds.add(integration.id);
  }

  const tokenOwnerClauses: Prisma.TokenWhereInput[] = [
    ...(ownerClauses as Prisma.TokenWhereInput[]),
    ...(integrationIds.size > 0
      ? [
          {
            ownerModel: 'Integration' as const,
            integrationId: { in: [...integrationIds] },
            ...(fullOnly
              ? {}
              : (delegateAccessWhere(integrationTokenRoles) as Prisma.TokenWhereInput)),
          },
        ]
      : []),
  ];
  if (tokenOwnerClauses.length === 0) return [];

  const tokenWhere: Prisma.TokenWhereInput = fullOnly
    ? { AND: [activeUnexpiredTokenWhere(now), { full: true }, { OR: tokenOwnerClauses }] }
    : { AND: [activeUnexpiredTokenWhere(now), { OR: tokenOwnerClauses }] };

  const tokens = await db.token.findMany({
    where: tokenWhere,
    select: { id: true },
  });
  return tokens.map((token) => token.id);
};
