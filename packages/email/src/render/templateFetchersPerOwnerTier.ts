/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { fetchEmailRowsAtOwner } from '@template/email/render/fetchEmailRowsAtOwner';
import { fetchersPerOwnerTier } from '@template/email/render/owner';
import type { OwnerScope } from '@template/email/render/types';

export const templateFetchersPerOwnerTier = (slug: string, ctx: OwnerScope) =>
  fetchersPerOwnerTier(ctx, (tier) =>
    fetchEmailRowsAtOwner(slug, [], ctx, tier).then((rows) => rows.template),
  );
