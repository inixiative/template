/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { db, type Prisma } from '@template/db';
import type { Role } from '@template/db/generated/client/enums';

export type DelegateAccessWhere =
  | { full: true }
  | { OR: [{ full: true }, { role: { in: Role[] } }] };

export type DelegateOwnerClause = (
  | { ownerModel: 'User'; userId: string | { in: string[] } }
  | { ownerModel: 'Organization'; organizationId: string }
  | { ownerModel: 'Space'; spaceId: string }
  | { ownerModel: 'OrganizationUser'; organizationId: string; userId: string }
  | { ownerModel: 'SpaceUser'; organizationId: string; spaceId: string; userId: string }
) &
  Partial<DelegateAccessWhere>;

export const activeUnexpiredTokenWhere = (now: Date): Prisma.TokenWhereInput => ({
  isActive: true,
  OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
});

export const delegateAccessWhere = (roles: readonly Role[]): DelegateAccessWhere =>
  roles.length === 0 ? { full: true } : { OR: [{ full: true }, { role: { in: [...roles] } }] };

/**
 * Expand delegate owner clauses through `Integration` and `Token` in at most two batched queries
 * (`integration.findMany` + `token.findMany`), respecting `full: true` / role ceilings and
 * active unexpired tokens.
 */
export const fetchDelegateTokenIds = async (
  ownerClauses: readonly DelegateOwnerClause[],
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
    ...ownerClauses,
    ...(integrationIds.size > 0
      ? [
          {
            ownerModel: 'Integration' as const,
            integrationId: { in: [...integrationIds] },
            ...(fullOnly ? {} : delegateAccessWhere(integrationTokenRoles)),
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
