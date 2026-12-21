/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type { EmailTemplate } from '@template/db/generated/client/client';
import { ownerInverseCascadeWhere } from '@template/email/render/ownerInverseCascadeWhere';

export type EmailTemplateDeleteImpact = {
  overrideTemplateCount: number;
};

/**
 * Counts not-deleted downstream template overrides for the same `(slug, locale)` across the
 * inverse owner cascade.
 */
export const fetchEmailTemplateDeleteImpact = async (
  template: Pick<
    EmailTemplate,
    'slug' | 'locale' | 'ownerModel' | 'organizationId' | 'spaceId' | 'userId' | 'inheritToSpaces'
  >,
): Promise<EmailTemplateDeleteImpact> => {
  const downstreamWhere = ownerInverseCascadeWhere('EmailTemplate', template, {
    includeOwnTier: false,
  });
  if (!downstreamWhere) return { overrideTemplateCount: 0 };

  const overrideTemplateCount = await db.withoutDeleted(() =>
    db.emailTemplate.count({
      where: {
        ...downstreamWhere,
        slug: template.slug,
        locale: template.locale,
      },
    }),
  );

  return { overrideTemplateCount };
};
