/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates, primitive:authz
 */
import { readRoute } from '#/lib/routeTemplates';
import { emailTemplateReadResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplateRead.schema';
import { Modules } from '#/modules/modules';

export const emailTemplateReadRoute = readRoute({
  model: Modules.emailTemplate,
  permission: 'read',
  responseSchema: emailTemplateReadResponseSchema,
});
