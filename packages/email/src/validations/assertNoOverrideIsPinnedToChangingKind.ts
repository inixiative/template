/**
 * @atlas
 * @kind validator
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { db, polymorphicKeyColumns } from '@template/db';
import type { EmailTemplate } from '@template/db/generated/client/client';
import { EmailOwnerModel } from '@template/db/generated/client/enums';
import { EmailKindValidationError } from '@template/email/errors/EmailKindValidationError';
import { fetchTemplateInheritedThroughOwnerCascade } from '@template/email/render/fetchTemplateInheritedThroughOwnerCascade';
import { ownerCascade, ownerScopeOfRow, ownerTierWhere } from '@template/email/render/owner';
import { isNil, omitBy } from 'lodash-es';

export const assertNoOverrideIsPinnedToChangingKind = async (
  template: Pick<
    EmailTemplate,
    'slug' | 'locale' | 'kind' | 'ownerModel' | 'organizationId' | 'spaceId' | 'userId'
  > & { inheritToSpaces?: boolean },
): Promise<void> => {
  const tiers = Object.values(EmailOwnerModel).filter((tier) =>
    ownerCascade(tier).slice(1).includes(template.ownerModel),
  );
  if (!tiers.length) return;
  const ownerKeys = omitBy(ownerTierWhere('EmailTemplate', template), isNil);
  const sameSlugRows = await db.emailTemplate.findMany({
    where: {
      ...ownerKeys,
      ownerModel: { in: tiers },
      slug: template.slug,
      locale: template.locale,
      kind: { not: template.kind },
    },
  });
  for (const row of sameSlugRows) {
    const cascade = ownerCascade(row.ownerModel).slice(1);
    const myRank = cascade.indexOf(template.ownerModel);
    if (myRank === -1) continue;
    if (
      template.ownerModel === 'Organization' &&
      template.inheritToSpaces === false &&
      row.ownerModel === 'Space'
    ) {
      continue;
    }
    const overridden = await fetchTemplateInheritedThroughOwnerCascade(
      template.slug,
      ownerScopeOfRow(row),
    );
    const currentRank = overridden
      ? cascade.indexOf(overridden.ownerModel)
      : Number.MAX_SAFE_INTEGER;
    if (currentRank < myRank) continue;
    const ownerIds = polymorphicKeyColumns('EmailTemplate', 'ownerModel', row.ownerModel)
      .map((column) => row[column as keyof typeof row])
      .filter((value): value is string => typeof value === 'string' && value.length > 0);
    const ownerLabel = ownerIds.length
      ? `${row.ownerModel} (${ownerIds.join(':')})`
      : row.ownerModel;
    throw new EmailKindValidationError(
      `An existing ${ownerLabel} override of "${template.slug}" (${row.locale}) must keep its ${row.kind} kind.`,
    );
  }
};
