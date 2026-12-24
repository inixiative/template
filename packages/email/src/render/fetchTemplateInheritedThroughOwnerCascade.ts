/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import type { TemplateWithSnapshot } from '@template/email/render/fetchEmailRowsAtOwner';
import { fetchFirstNonEmptyResult } from '@template/email/render/owner';
import { templateFetchersPerOwnerTier } from '@template/email/render/templateFetchersPerOwnerTier';
import type { OwnerScope } from '@template/email/render/types';

// The row a template at this owner overrides: the first one down the cascade below its own tier.
export const fetchTemplateInheritedThroughOwnerCascade = (
  slug: string,
  ctx: OwnerScope,
): Promise<TemplateWithSnapshot | null> =>
  fetchFirstNonEmptyResult(templateFetchersPerOwnerTier(slug, ctx).slice(1));
