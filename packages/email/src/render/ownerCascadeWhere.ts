/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { ownerCascade, ownerWhere } from '@template/email/render/owner';
import type { OwnerScope } from '@template/email/render/types';

export const ownerCascadeWhere = (model: 'EmailTemplate' | 'EmailComponent', ctx: OwnerScope) => ({
  OR: ownerCascade(ctx.ownerModel).map((tier) => ownerWhere(model, ctx, tier)),
});
