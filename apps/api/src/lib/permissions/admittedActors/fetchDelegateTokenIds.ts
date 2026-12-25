/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { db, type Prisma } from '@template/db';
import type { Role } from '@template/db/generated/client/enums';
import { activeUnexpiredTokenWhere } from '#/lib/permissions/admittedActors/activeUnexpiredTokenWhere';
import {
  type DelegateOwnerWhere,
  delegateRoleOrFullWhere,
} from '#/lib/permissions/admittedActors/staticGrantWhere';

export const fetchDelegateTokenIds = async (
  ownerWheres: readonly DelegateOwnerWhere[],
  {
    now,
    directIntegrationIds = [],
    integrationTokenRoles = [],
    fullOnly = false,
  }: {
    now: Date;
    directIntegrationIds?: Iterable<string>;
    integrationTokenRoles?: Iterable<Role>;
    fullOnly?: boolean;
  },
): Promise<string[]> => {
  const integrationIds = new Set<string>(directIntegrationIds);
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
            ...(fullOnly ? {} : delegateRoleOrFullWhere(integrationTokenRoles)),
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
