/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { ownerCascadeWhere } from '@template/email/render';
import { type EmailOwnerRef, ownerTierWhere } from '@template/email/render/owner';
import type { Context } from 'hono';
import { emailLibraryRowsWithOwnership } from '#/lib/email/emailLibraryRowsWithOwnership';
import { hydrateEmailRows } from '#/lib/email/hydrateEmailRows';
import { paginate } from '#/lib/prisma/paginate';
import type { AppEnv } from '#/types/appEnv';

export const fetchEmailComponentsAtOwner = async (
  c: Context<AppEnv>,
  owner: EmailOwnerRef,
  { cascade = true }: { cascade?: boolean } = {},
) => {
  const db = c.get('db');
  const { data, pagination } = await paginate(c, db.emailComponent, {
    where: cascade
      ? ownerCascadeWhere('EmailComponent', owner)
      : ownerTierWhere('EmailComponent', owner),
    orderBy: [{ slug: 'asc' }, { updatedAt: 'desc' }],
  });
  const hydrated = await hydrateEmailRows(data, cascade ? owner : undefined);
  return { data: emailLibraryRowsWithOwnership(hydrated, owner), pagination };
};
