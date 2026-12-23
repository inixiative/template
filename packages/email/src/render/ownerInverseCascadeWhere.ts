/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { EmailOwnerModel } from '@template/db/generated/client/enums';
import {
  type EmailOwnedModel,
  type EmailOwnerRef,
  ownerCascade,
  ownerTierWhere,
  tierRequiresInheritToSpaces,
} from '@template/email/render/owner';
import { isNil, omitBy } from 'es-toolkit';

type OwnerInverseCascadeRow = EmailOwnerRef & {
  inheritToSpaces?: boolean;
};

export const ownerInverseCascadeWhere = (
  model: EmailOwnedModel,
  row: OwnerInverseCascadeRow,
  { includeOwnTier = false }: { includeOwnTier?: boolean } = {},
): Record<string, unknown> | null => {
  const tiers = Object.values(EmailOwnerModel).filter((tier) => {
    const chain = includeOwnTier ? ownerCascade(tier) : ownerCascade(tier).slice(1);
    if (!chain.includes(row.ownerModel)) return false;
    if (row.inheritToSpaces === false && tierRequiresInheritToSpaces(row.ownerModel, tier)) {
      return false;
    }
    return true;
  });
  if (!tiers.length) return null;

  const ownerKeys = omitBy(ownerTierWhere(model, row), isNil);
  return {
    ...ownerKeys,
    ownerModel: { in: tiers },
  };
};
