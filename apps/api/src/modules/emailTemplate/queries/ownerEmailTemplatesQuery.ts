/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma, primitive:authz
 */
import type { Prisma } from '@template/db';
import { ownerCascadeWhere } from '@template/email/render';
import type { Context } from 'hono';
import { contextEmailOwner } from '#/lib/email/contextEmailOwner';
import { fetchAdmittedRecordsWhere } from '#/lib/prisma/admittedRecordsWhere';
import type { AppEnv } from '#/types/appEnv';

export const ownerEmailTemplatesQuery = async (c: Context<AppEnv>) => {
  const owner = contextEmailOwner(c);
  const where = (await fetchAdmittedRecordsWhere(c, 'emailTemplate', 'read', {
    rootWhere: ownerCascadeWhere('EmailTemplate', owner),
  })) as Prisma.EmailTemplateWhereInput;

  return {
    owner,
    where,
    defaultOrderBy: [{ slug: 'asc' as const }, { updatedAt: 'desc' as const }],
  };
};
