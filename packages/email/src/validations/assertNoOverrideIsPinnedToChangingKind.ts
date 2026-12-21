/**
 * @atlas
 * @kind validator
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { db, polymorphicKeyColumns } from '@template/db';
import type { EmailTemplate } from '@template/db/generated/client/client';
import { EmailKindValidationError } from '@template/email/errors/EmailKindValidationError';
import { fetchTemplateInheritedThroughOwnerCascade } from '@template/email/render/fetchTemplateInheritedThroughOwnerCascade';
import {
  ownerCascade,
  ownerScopeOfRow,
  ownerTierHasOptionalChildInheritance,
  ownerWhere,
} from '@template/email/render/owner';
import { ownerInverseCascadeWhere } from '@template/email/render/ownerInverseCascadeWhere';

export const assertNoOverrideIsPinnedToChangingKind = async (
  template: Pick<
    EmailTemplate,
    'slug' | 'locale' | 'kind' | 'ownerModel' | 'organizationId' | 'spaceId' | 'userId'
  > & { inheritToSpaces?: boolean },
): Promise<void> => {
  let inheritToSpaces = template.inheritToSpaces;
  if (inheritToSpaces === undefined && ownerTierHasOptionalChildInheritance(template.ownerModel)) {
    const storedRow = await db.withoutDeleted(() =>
      db.emailTemplate.findFirst({
        where: { slug: template.slug, ...ownerWhere('EmailTemplate', ownerScopeOfRow(template)) },
      }),
    );
    inheritToSpaces = storedRow?.inheritToSpaces;
  }

  const downstreamWhere = ownerInverseCascadeWhere(
    'EmailTemplate',
    { ...template, inheritToSpaces },
    { includeOwnTier: false },
  );
  if (!downstreamWhere) return;

  const sameSlugRows = await db.emailTemplate.findMany({
    where: {
      ...downstreamWhere,
      slug: template.slug,
      locale: template.locale,
      kind: { not: template.kind },
    },
  });
  for (const row of sameSlugRows) {
    const cascade = ownerCascade(row.ownerModel).slice(1);
    const myRank = cascade.indexOf(template.ownerModel);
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
