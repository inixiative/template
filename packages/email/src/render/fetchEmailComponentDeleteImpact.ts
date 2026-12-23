/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import type { EmailComponent } from '@template/db/generated/client/client';
import type { EmailRenderError } from '@template/email/errors/EmailRenderError';
import { fetchComponentResolutionOfTemplate } from '@template/email/render/fetchComponentResolutionOfTemplate';
import { fetchComponentsThroughOwnerCascade } from '@template/email/render/fetchComponentsThroughOwnerCascade';
import { fetchEmailTemplatesResolvingComponents } from '@template/email/render/fetchEmailTemplatesResolvingComponents';
import { ownerScopeKey } from '@template/email/render/owner';
import {
  hasUnconditionalUnsubscribe,
  unconditionalUnsubscribeIssue,
} from '@template/email/render/unconditionalUnsubscribe';
import { differenceBy } from 'es-toolkit';

export type EmailComponentDeleteImpact = {
  fallbackTemplateCount: number;
  degradedTemplateCount: number;
};

const failureKey = (error: EmailRenderError): string => `${error.type}:${error.slug}`;

export const fetchEmailComponentDeleteImpact = async (
  component: EmailComponent,
): Promise<EmailComponentDeleteImpact> => {
  const resolved = await fetchEmailTemplatesResolvingComponents([component]);
  const fallbackByScopeKey = new Map<string, boolean>();
  let fallbackTemplateCount = 0;
  let degradedTemplateCount = 0;

  for (const { template, scope, resolution: before } of resolved) {
    const scopeKey = ownerScopeKey(scope);
    let hasFallback = fallbackByScopeKey.get(scopeKey);
    if (hasFallback === undefined) {
      const fallbackMap = await fetchComponentsThroughOwnerCascade([component.slug], scope, {
        excludeComponentId: component.id,
      });
      hasFallback = Boolean(fallbackMap[component.slug]);
      fallbackByScopeKey.set(scopeKey, hasFallback);
    }

    const after = await fetchComponentResolutionOfTemplate(template.mjml, scope, component.id);
    const introducedFailure = differenceBy(after.failures, before.failures, failureKey).length > 0;
    const brokeUnsubscribe =
      unconditionalUnsubscribeIssue(template, after.composed) !== null &&
      hasUnconditionalUnsubscribe(before.composed);

    if (hasFallback && !introducedFailure && !brokeUnsubscribe) fallbackTemplateCount++;
    else degradedTemplateCount++;
  }

  return { fallbackTemplateCount, degradedTemplateCount };
};
