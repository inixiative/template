/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import type { Prisma } from '@template/db';

export const activeUnexpiredTokenWhere = (now: Date): Prisma.TokenWhereInput => ({
  isActive: true,
  OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
});
