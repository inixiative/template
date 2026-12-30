/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import { hydrateEmailRows, ownerCascadeWhere } from '@template/email/render';
import type { EmailOwnerRef } from '@template/email/render/owner';
import type { Context } from 'hono';
import { paginate } from '#/lib/paginate';
import { fetchAdmittedRecordsWhere } from '#/lib/prisma/admittedRecordsWhere';
import type { AppEnv } from '#/types/appEnv';

export const fetchEmailTemplatesAtOwner = async (c: Context<AppEnv>, owner: EmailOwnerRef) => {
  const where = await fetchAdmittedRecordsWhere(c, 'emailTemplate', 'read', {
    rootWhere: ownerCascadeWhere('EmailTemplate', owner),
  });
  const { data, pagination } = await paginate(c, db.emailTemplate, {
    where,
    defaultOrderBy: [{ slug: 'asc' }, { updatedAt: 'desc' }],
  });
  const hydrated = await hydrateEmailRows(data, owner);
  return { data: hydrated, pagination };
};
