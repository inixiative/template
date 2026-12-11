/**
 * @atlas
 * @kind validator
 * @partOf feature:email
 * @uses infrastructure:prisma, primitive:errors
 */

import { db } from '@template/db';
import type { EmailTemplate } from '@template/db/generated/client/client';
import { fetchTemplateInheritedThroughOwnerCascade } from '@template/email/render/fetchTemplateInheritedThroughOwnerCascade';
import { ownerScopeOfRow } from '@template/email/render/owner';
import { makeError } from '#/lib/errors';

export const assertNoOverrideIsPinnedToChangingKind = async (
  template: Pick<EmailTemplate, 'id' | 'slug' | 'locale' | 'kind'>,
): Promise<void> => {
  const sameSlugRows = await db.emailTemplate.findMany({
    where: { slug: template.slug, locale: template.locale, kind: { not: template.kind } },
  });
  for (const row of sameSlugRows) {
    const overridden = await fetchTemplateInheritedThroughOwnerCascade(
      template.slug,
      ownerScopeOfRow(row),
    );
    if (overridden?.id !== template.id) continue;
    throw makeError({
      status: 422,
      message: `An existing override must keep its ${row.kind} kind.`,
    });
  }
};
