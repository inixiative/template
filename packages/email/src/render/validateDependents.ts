/**
 * @atlas
 * @kind validator
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type { EmailTemplate } from '@template/db/generated/client/client';
import {
  DependentTemplateError,
  type DependentTemplateIssue,
} from '@template/email/errors/DependentTemplateError';
import { fetchEmbeddingComponentSlugs } from '@template/email/render/fetchEmbeddingComponentSlugs';
import { fetchTemplateThroughOwnerCascade } from '@template/email/render/fetchTemplateThroughOwnerCascade';
import { ownerCascade, ownerWhere } from '@template/email/render/owner';
import type { LensForSlug } from '@template/email/render/save';
import type { OwnerScope, RenderObserver } from '@template/email/render/types';
import {
  hasUnconditionalUnsubscribe,
  unconditionalUnsubscribeIssue,
} from '@template/email/render/withoutConditionals';
import { validateConditions } from '@template/email/validations/validateConditions';
import { validateTokens } from '@template/email/validations/validateTokens';

export type TemplateExpander = (mjml: string, observer?: RenderObserver) => Promise<string>;

export type ValidateDependentsExpanders = {
  expandPending: TemplateExpander;
  expandPrevious: TemplateExpander;
};

export const fetchEffectiveTemplatesInOwnerScope = async (
  componentSlugs: readonly string[],
  ctx: OwnerScope,
): Promise<EmailTemplate[]> => {
  const cascade = ownerCascade(ctx.ownerModel);
  const componentCascadeWhere = {
    OR: cascade.map((tier) => ownerWhere('EmailComponent', ctx, tier)),
  };
  const affectedSlugs = await fetchEmbeddingComponentSlugs(componentSlugs, componentCascadeWhere);
  if (!affectedSlugs.length) return [];

  const matched = await db.withoutDeleted(() =>
    db.emailTemplate.findMany({
      where: {
        OR: cascade.map((tier) => ownerWhere('EmailTemplate', ctx, tier)),
        componentSlugs: { hasSome: affectedSlugs },
      },
    }),
  );
  if (!matched.length) return [];

  const matchedIds = new Set(matched.map((template) => template.id));
  const candidateSlugs = [...new Set(matched.map((template) => template.slug))];
  const winners = await Promise.all(
    candidateSlugs.map((slug) => fetchTemplateThroughOwnerCascade(slug, ctx)),
  );
  return winners.filter(
    (winner): winner is NonNullable<typeof winner> => winner !== null && matchedIds.has(winner.id),
  );
};

/**
 * Validates that every effective template at `ctx` (owned or inherited) embedding any of
 * `componentSlugs` remains valid against its lens and keeps an unconditional unsubscribe link
 * when it previously had one.
 */
export const validateDependents = async (
  componentSlugs: readonly string[],
  savingTemplateSlug: string | null,
  ctx: OwnerScope,
  lensFor: LensForSlug,
  { expandPending, expandPrevious }: ValidateDependentsExpanders,
): Promise<void> => {
  if (!componentSlugs.length) return;
  const broken: DependentTemplateIssue[] = [];
  for (const template of await fetchEffectiveTemplatesInOwnerScope(componentSlugs, ctx)) {
    if (savingTemplateSlug && template.slug === savingTemplateSlug) continue;
    const lens = await lensFor(template.slug, ctx);
    if (!lens) continue;

    const composed = await expandPending(template.mjml);
    const issues = [
      ...validateConditions(composed, { lens }),
      ...validateTokens(composed, { lens }),
      ...validateTokens(template.subject, { lens, isSubject: true }),
    ];

    const unsubscribeIssue = unconditionalUnsubscribeIssue(template, composed);
    if (unsubscribeIssue) {
      let previousRenderFailed = false;
      const previousComposed = await expandPrevious(template.mjml, {
        onRenderFailure: () => {
          previousRenderFailed = true;
        },
      });
      if (previousRenderFailed || hasUnconditionalUnsubscribe(previousComposed)) {
        issues.push(unsubscribeIssue);
      }
    }

    if (issues.length) broken.push({ slug: template.slug, issues });
  }
  if (broken.length) throw new DependentTemplateError(componentSlugs[0]!, broken);
};
