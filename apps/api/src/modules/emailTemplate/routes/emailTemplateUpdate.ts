/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates, primitive:authz
 */
import { updateRoute } from '#/lib/routeTemplates';
import { validatePermission } from '#/middleware/validations/validatePermission';
import { emailTemplateReadResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplateRead.schema';
import { emailTemplateUpdateBodySchema } from '#/modules/emailTemplate/schemas/emailTemplateUpdate.schema';
import { Modules } from '#/modules/modules';

export const emailTemplateUpdateRoute = updateRoute({
  model: Modules.emailTemplate,
  middleware: [validatePermission('manage')],
  bodySchema: emailTemplateUpdateBodySchema,
  responseSchema: emailTemplateReadResponseSchema,
  description:
    'Saves an edit through the email save path; the draft must pass preflight. Components it carries are written with it.',
});
