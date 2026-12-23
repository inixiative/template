/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type { EmailTemplate } from '@template/db/generated/client/client';
import { fetchEmbeddingComponentSlugs } from '@template/email/render/fetchEmbeddingComponentSlugs';
import { fetchTemplateThroughOwnerCascade } from '@template/email/render/fetchTemplateThroughOwnerCascade';
import { ownerCascadeWhere } from '@template/email/render/ownerCascadeWhere';
import type { OwnerScope } from '@template/email/render/types';
import { uniqMap } from '@template/shared/utils/uniqMap';

export const fetchEffectiveTemplatesInOwnerScope = async (
  componentSlugs: readonly string[],
  ctx: OwnerScope,
): Promise<EmailTemplate[]> => {
  const affectedSlugs = await fetchEmbeddingComponentSlugs(componentSlugs, {
    locale: ctx.locale,
    ...ownerCascadeWhere('EmailComponent', ctx),
  });
  if (!affectedSlugs.length) return [];

  const matched = await db.withoutDeleted(() =>
    db.emailTemplate.findMany({
      where: {
        locale: ctx.locale,
        ...ownerCascadeWhere('EmailTemplate', ctx),
        componentSlugs: { hasSome: affectedSlugs },
      },
    }),
  );
  if (!matched.length) return [];

  const matchedIds = new Set(matched.map((template) => template.id));
  const candidateSlugs = uniqMap(matched, (template) => template.slug);
  const winners = await Promise.all(
    candidateSlugs.map((slug) => fetchTemplateThroughOwnerCascade(slug, ctx)),
  );
  return winners.filter(
    (winner): winner is NonNullable<typeof winner> => winner !== null && matchedIds.has(winner.id),
  );
};
