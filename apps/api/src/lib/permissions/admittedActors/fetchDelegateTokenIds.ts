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

export type DelegateOwnerWhere = (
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

export const delegateAccessWhere = (roles: Iterable<Role>): DelegateAccessWhere => {
  const roleList = [...roles];
  return roleList.length === 0
    ? { full: true }
    : { OR: [{ full: true }, { role: { in: roleList } }] };
};

/**
 * Expand delegate owner `where` fragments through `Integration` and `Token` in at most two batched
 * queries (`integration.findMany` + `token.findMany`), respecting `full: true` / role ceilings and
 * active unexpired tokens.
 */
export const fetchDelegateTokenIds = async (
  ownerWheres: readonly DelegateOwnerWhere[],
  {
    now,
    seedIntegrationIds = [],
    integrationTokenRoles = [],
    fullOnly = false,
  }: {
    now: Date;
    seedIntegrationIds?: Iterable<string>;
    integrationTokenRoles?: Iterable<Role>;
    fullOnly?: boolean;
  },
): Promise<string[]> => {
  const integrationIds = new Set<string>(seedIntegrationIds);
  if (ownerWheres.length > 0) {
    const integrationWhere: Prisma.IntegrationWhereInput = fullOnly
      ? { full: true, OR: [...ownerWheres] }
      : { OR: [...ownerWheres] };
    const integrations = await db.integration.findMany({
      where: integrationWhere,
      select: { id: true },
    });
    for (const integration of integrations) integrationIds.add(integration.id);
  }

  const tokenOwnerWheres: Prisma.TokenWhereInput[] = [
    ...ownerWheres,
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
  if (tokenOwnerWheres.length === 0) return [];

  const tokenWhere: Prisma.TokenWhereInput = fullOnly
    ? { AND: [activeUnexpiredTokenWhere(now), { full: true }, { OR: tokenOwnerWheres }] }
    : { AND: [activeUnexpiredTokenWhere(now), { OR: tokenOwnerWheres }] };

  const tokens = await db.token.findMany({
    where: tokenWhere,
    select: { id: true },
  });
  return tokens.map((token) => token.id);
};
