/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import {
  EMAIL_OWNER_FIELDS,
  type EmailOwnerRef,
  ownerScopeOfRow,
} from '@template/email/render/owner';
import { ownerInverseCascadeWhere } from '@template/email/render/ownerInverseCascadeWhere';
import type { OwnerScope } from '@template/email/render/types';

export const fetchDownstreamComponentScopes = async (
  row: EmailOwnerRef & { locale: string; inheritToSpaces?: boolean },
): Promise<OwnerScope[]> => {
  const where = ownerInverseCascadeWhere('EmailComponent', row, { includeOwnTier: false });
  if (!where) return [];

  const rows = await db.withoutDeleted(() =>
    db.emailComponent.findMany({
      where: { ...where, locale: row.locale },
      distinct: [...EMAIL_OWNER_FIELDS],
      select: {
        ownerModel: true,
        organizationId: true,
        spaceId: true,
        userId: true,
        locale: true,
      },
    }),
  );

  return rows.map(ownerScopeOfRow);
};
