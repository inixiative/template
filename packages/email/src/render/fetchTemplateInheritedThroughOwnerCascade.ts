/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import {
  fetchEmailRowsAtOwner,
  type TemplateWithSnapshot,
} from '@template/email/render/fetchEmailRowsAtOwner';
import { fetchersPerOwnerTier, fetchFirstNonEmptyResult } from '@template/email/render/owner';
import type { OwnerScope } from '@template/email/render/types';

// The row a template at this owner overrides: the first one down the cascade below its own tier.
export const fetchTemplateInheritedThroughOwnerCascade = (
  slug: string,
  ctx: OwnerScope,
): Promise<TemplateWithSnapshot | null> =>
  fetchFirstNonEmptyResult(
    fetchersPerOwnerTier(ctx, (tier) =>
      fetchEmailRowsAtOwner(slug, [], ctx, tier).then((rows) => rows.template),
    ).slice(1),
  );
