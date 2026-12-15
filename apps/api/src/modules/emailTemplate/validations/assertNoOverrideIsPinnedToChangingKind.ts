/**
 * @atlas
 * @kind validator
 * @partOf feature:email
 * @uses infrastructure:prisma, primitive:errors
 */

import { db } from '@template/db';
import type { EmailTemplate } from '@template/db/generated/client/client';
import { EmailOwnerModel } from '@template/db/generated/client/enums';
import { fetchTemplateInheritedThroughOwnerCascade } from '@template/email/render/fetchTemplateInheritedThroughOwnerCascade';
import { ownerCascade, ownerScopeOfRow, ownerTierWhere } from '@template/email/render/owner';
import { isNil, omitBy } from 'lodash-es';
import { makeError } from '#/lib/errors';

export const assertNoOverrideIsPinnedToChangingKind = async (
  template: EmailTemplate,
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
    select: {
      ownerModel: true,
      organizationId: true,
      spaceId: true,
      userId: true,
      locale: true,
      kind: true,
    },
  });
  for (const row of sameSlugRows) {
    const overridden = await fetchTemplateInheritedThroughOwnerCascade(
      template.slug,
      ownerScopeOfRow(row),
    );
    if (overridden?.id !== template.id) continue;
    throw makeError({
      status: 422,
      message: `An existing ${row.ownerModel} override of "${template.slug}" (${row.locale}) must keep its ${row.kind} kind.`,
    });
  }
};
