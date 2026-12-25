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
  ownerScopeKey,
  ownerScopeOfRow,
} from '@template/email/render/owner';
import { ownerInverseCascadeWhere } from '@template/email/render/ownerInverseCascadeWhere';
import type { OwnerScope } from '@template/email/render/types';
import { uniqBy } from 'es-toolkit';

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

  const scopes = rows.map(ownerScopeOfRow);
  if (!where.ownerModel.in.includes('Space')) return scopes;

  const nonInheritingOrganizationWhere = {
    ownerModel: 'Organization',
    locale: row.locale,
    inheritToSpaces: false,
  } as const;
  const spaces = await db.withoutDeleted(() =>
    db.space.findMany({
      where: {
        organizationId: row.organizationId ?? undefined,
        organization: {
          OR: [
            { emailComponents: { some: nonInheritingOrganizationWhere } },
            { emailTemplates: { some: nonInheritingOrganizationWhere } },
          ],
        },
      },
      select: { id: true, organizationId: true },
    }),
  );
  for (const { id, organizationId } of spaces)
    scopes.push({ ownerModel: 'Space', organizationId, spaceId: id, locale: row.locale });
  return uniqBy(scopes, ownerScopeKey);
};
