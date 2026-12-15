/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { ownerCascadeWhere } from '@template/email/render';
import { type EmailOwnerRef, ownerTierWhere } from '@template/email/render/owner';
import type { Context } from 'hono';
import { paginate } from '#/lib/prisma/paginate';
import { emailTemplateLibraryRows } from '#/modules/emailTemplate/services/emailTemplateLibraryRows';
import type { AppEnv } from '#/types/appEnv';

export const fetchEmailTemplatesAtOwner = async (
  c: Context<AppEnv>,
  owner: EmailOwnerRef,
  { cascade = true }: { cascade?: boolean } = {},
) => {
  const db = c.get('db');
  const { data, pagination } = await paginate(c, db.emailTemplate, {
    where: cascade
      ? ownerCascadeWhere('EmailTemplate', owner)
      : ownerTierWhere('EmailTemplate', owner),
    orderBy: [{ slug: 'asc' }, { updatedAt: 'desc' }],
  });
  return { data: emailTemplateLibraryRows(data, owner), pagination };
};
