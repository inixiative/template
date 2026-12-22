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
import { ownerScopeOfRow } from '@template/email/render/owner';
import { inheritingOwnersWhere } from '@template/email/render/ownerCascadeWhere';

export const assertNoOverrideIsPinnedToChangingKind = async (
  template: EmailTemplate,
): Promise<void> => {
  const inheritingWhere = inheritingOwnersWhere('EmailTemplate', template, { includeSelf: false });
  if (!inheritingWhere) return;
  const sameSlugRows = await db.emailTemplate.findMany({
    where: {
      ...inheritingWhere,
      slug: template.slug,
      locale: template.locale,
      kind: { not: template.kind },
    },
  });
  for (const row of sameSlugRows) {
    const overridden = await fetchTemplateInheritedThroughOwnerCascade(
      template.slug,
      ownerScopeOfRow(row),
    );
    if (overridden?.id !== template.id) continue;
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
