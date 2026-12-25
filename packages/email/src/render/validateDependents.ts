/**
 * @atlas
 * @kind validator
 * @partOf feature:email
 * @uses infrastructure:prisma, primitive:shared
 */
import {
  DependentTemplateError,
  type DependentTemplateIssue,
} from '@template/email/errors/DependentTemplateError';
import { fetchEffectiveTemplatesInOwnerScope } from '@template/email/render/fetchEffectiveTemplatesInOwnerScope';
import type { LensForSlug } from '@template/email/render/save';
import type { OwnerScope, RenderObserver } from '@template/email/render/types';
import {
  hasUnconditionalUnsubscribe,
  unconditionalUnsubscribeIssue,
} from '@template/email/render/unconditionalUnsubscribe';
import { conditionIssues } from '@template/email/validations/validateConditions';
import { tokenIssues } from '@template/email/validations/validateTokens';
import { throwCollectedErrorsAsync } from '@template/shared/utils';

export type TemplateExpander = (mjml: string, observer?: RenderObserver) => Promise<string>;

export type ValidateDependentsExpanders = {
  expandPending: TemplateExpander;
  expandPrevious: TemplateExpander;
};

export const validateDependents = async (
  componentSlugs: readonly string[],
  savingTemplateSlug: string | null,
  ctx: OwnerScope,
  lensFor: LensForSlug,
  { expandPending, expandPrevious }: ValidateDependentsExpanders,
): Promise<void> => {
  if (!componentSlugs.length) return;
  await throwCollectedErrorsAsync<DependentTemplateIssue>(
    (broken) => new DependentTemplateError(componentSlugs[0]!, broken),
    async (broken) => {
      for (const template of await fetchEffectiveTemplatesInOwnerScope(componentSlugs, ctx)) {
        if (savingTemplateSlug && template.slug === savingTemplateSlug) continue;
        const lens = await lensFor(template.slug, ctx);
        if (!lens) continue;

        const composed = await expandPending(template.mjml);
        const issues = [
          ...conditionIssues(composed, { lens }),
          ...tokenIssues(composed, { lens }),
          ...tokenIssues(template.subject, { lens, isSubject: true }),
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
    },
  );
};
