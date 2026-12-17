/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates, primitive:authz
 */
import { readRoute } from '#/lib/routeTemplates';
import { validatePermission } from '#/middleware/validations/validatePermission';
import { emailTemplateReadResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplateRead.schema';
import { Modules } from '#/modules/modules';

export const emailTemplateReadRoute = readRoute({
  model: Modules.emailTemplate,
  middleware: [validatePermission('read')],
  responseSchema: emailTemplateReadResponseSchema,
});
