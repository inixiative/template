/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { EmailOwnerModel } from '@template/db/generated/client/enums';
import { polymorphicKeyColumns } from '@template/db/registries/polymorphicAxisPointsAt';
import { type EmailOwnerRef, ownerCascade, ownerTierWhere } from '@template/email/render/owner';
import { pick } from 'lodash-es';

export const ownerCascadeWhere = (
  model: 'EmailTemplate' | 'EmailComponent',
  owner: EmailOwnerRef,
) => ({
  OR: ownerCascade(owner.ownerModel).map((tier) => ownerTierWhere(model, owner, tier)),
});

export const inheritingOwnersWhere = (
  model: 'EmailTemplate' | 'EmailComponent',
  owner: EmailOwnerRef,
  options?: { includeSelf?: boolean },
): Record<string, unknown> | null => {
  const includeSelf = options?.includeSelf ?? true;
  const tiers = Object.values(EmailOwnerModel).filter((tier) => {
    const chain = includeSelf ? ownerCascade(tier) : ownerCascade(tier).slice(1);
    return chain.includes(owner.ownerModel);
  });
  if (!tiers.length) return null;
  return {
    ownerModel: { in: tiers },
    ...pick(owner, polymorphicKeyColumns(model, 'ownerModel', owner.ownerModel)),
  };
};
