/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import {
  type EmailOwnedModel,
  type EmailOwnerRef,
  ownerCascade,
  ownerTierWhere,
} from '@template/email/render/owner';

export const ownerCascadeWhere = (model: EmailOwnedModel, owner: EmailOwnerRef) => ({
  OR: ownerCascade(owner.ownerModel).map((tier) => ownerTierWhere(model, owner, tier)),
});
