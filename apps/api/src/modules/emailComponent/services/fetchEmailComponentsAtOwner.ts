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
import { paginate } from '#/lib/prisma/paginate';
import type { AppEnv } from '#/types/appEnv';

export const fetchEmailComponentsAtOwner = async (c: Context<AppEnv>, owner: EmailOwnerRef) => {
  const { data, pagination } = await paginate(c, db.emailComponent, {
    where: ownerCascadeWhere('EmailComponent', owner),
    defaultOrderBy: [{ slug: 'asc' }, { updatedAt: 'desc' }],
  });
  const hydrated = await hydrateEmailRows(data, owner);
  return { data: hydrated, pagination };
};
