/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates, primitive:authz
 */
import { readRoute } from '#/lib/routeTemplates';
import { emailTemplateDeleteImpactResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplateDeleteImpact.schema';
import { Modules } from '#/modules/modules';

export const emailTemplateDeleteImpactRoute = readRoute({
  model: Modules.emailTemplate,
  action: 'deleteImpact',
  permission: 'manage',
  responseSchema: emailTemplateDeleteImpactResponseSchema,
  description:
    'Pre-delete impact for this template: counts downstream not-deleted overrides across the inverse owner cascade.',
});
