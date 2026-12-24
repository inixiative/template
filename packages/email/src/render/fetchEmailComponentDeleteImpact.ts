/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import type { EmailComponent } from '@template/db/generated/client/client';
import type { EmailRenderError } from '@template/email/errors/EmailRenderError';
import { fetchComponentResolutionOfTemplate } from '@template/email/render/fetchComponentResolutionOfTemplate';
import { fetchEmailTemplatesResolvingComponents } from '@template/email/render/fetchEmailTemplatesResolvingComponents';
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
  const degradedByTemplateId = new Map<string, boolean>();

  for (const { template, scope, resolution: before } of resolved) {
    if (degradedByTemplateId.get(template.id)) continue;

    const after = await fetchComponentResolutionOfTemplate(template.mjml, scope, component.id);
    const introducedFailure = differenceBy(after.failures, before.failures, failureKey).length > 0;
    const brokeUnsubscribe =
      unconditionalUnsubscribeIssue(template, after.composed) !== null &&
      hasUnconditionalUnsubscribe(before.composed);
    const degraded = introducedFailure || brokeUnsubscribe;

    degradedByTemplateId.set(
      template.id,
      degraded || degradedByTemplateId.get(template.id) === true,
    );
  }

  let fallbackTemplateCount = 0;
  let degradedTemplateCount = 0;
  for (const degraded of degradedByTemplateId.values()) {
    if (degraded) degradedTemplateCount++;
    else fallbackTemplateCount++;
  }

  return { fallbackTemplateCount, degradedTemplateCount };
};
