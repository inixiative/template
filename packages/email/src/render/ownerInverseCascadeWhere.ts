/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { EmailOwnerModel } from '@template/db/generated/client/enums';
import { type EmailOwnerRef, ownerCascade, ownerTierWhere } from '@template/email/render/owner';
import { isNil, omitBy } from 'lodash-es';

type EmailOwnedModel = 'EmailTemplate' | 'EmailComponent';

type OwnerInverseCascadeRow = EmailOwnerRef & {
  inheritToSpaces?: boolean;
};

/**
 * Prisma `where` matching rows in tiers downstream of `row` along the inverse owner cascade
 * (derived strictly from `ownerCascade` and `ownerTierWhere`, never hand-coded tier checks).
 * Returns `null` when no downstream tiers exist for `row` under the requested options.
 */
export const ownerInverseCascadeWhere = (
  model: EmailOwnedModel,
  row: OwnerInverseCascadeRow,
  { includeOwnTier = false }: { includeOwnTier?: boolean } = {},
): Record<string, unknown> | null => {
  if (row.ownerModel === 'Organization' && row.inheritToSpaces === false) {
    return includeOwnTier ? ownerTierWhere(model, row) : null;
  }

  const tiers = Object.values(EmailOwnerModel).filter((tier) => {
    const chain = includeOwnTier ? ownerCascade(tier) : ownerCascade(tier).slice(1);
    return chain.includes(row.ownerModel);
  });
  if (!tiers.length) return null;

  const ownerKeys = omitBy(ownerTierWhere(model, row), isNil);
  return {
    ...ownerKeys,
    ownerModel: { in: tiers },
  };
};
