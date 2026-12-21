/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type { EmailTemplate } from '@template/db/generated/client/client';
import { EmailOwnerModel } from '@template/db/generated/client/enums';
import { ownerCascade, ownerTierWhere } from '@template/email/render/owner';
import { isNil, omitBy } from 'lodash-es';

export type EmailTemplateDeleteImpact = {
  overrideCount: number;
};

/**
 * Counts downstream live template overrides for the same `(slug, locale)` across the inverse
 * owner cascade. Never uses a hand-written owner filter; derives downstream tiers from
 * `ownerCascade` and `ownerTierWhere`.
 */
export const computeEmailTemplateDeleteImpact = async (
  template: Pick<
    EmailTemplate,
    'slug' | 'locale' | 'ownerModel' | 'organizationId' | 'spaceId' | 'userId' | 'inheritToSpaces'
  >,
): Promise<EmailTemplateDeleteImpact> => {
  if (template.ownerModel === 'Organization' && !template.inheritToSpaces) {
    return { overrideCount: 0 };
  }

  const downstreamTiers = Object.values(EmailOwnerModel).filter((tier) =>
    ownerCascade(tier).slice(1).includes(template.ownerModel),
  );
  if (!downstreamTiers.length) return { overrideCount: 0 };

  const ownerKeys = omitBy(ownerTierWhere('EmailTemplate', template), isNil);
  const overrideCount = await db.withoutDeleted(() =>
    db.emailTemplate.count({
      where: {
        ...ownerKeys,
        ownerModel: { in: downstreamTiers },
        slug: template.slug,
        locale: template.locale,
      },
    }),
  );

  return { overrideCount };
};
