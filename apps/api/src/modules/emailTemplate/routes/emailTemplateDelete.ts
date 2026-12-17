/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates, primitive:authz
 */
import { deleteRoute } from '#/lib/routeTemplates';
import { validatePermission } from '#/middleware/validations/validatePermission';
import { emailTemplateReadResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplateRead.schema';
import { Modules } from '#/modules/modules';

export const emailTemplateDeleteRoute = deleteRoute({
  model: Modules.emailTemplate,
  middleware: [validatePermission('manage')],
  responseSchema: emailTemplateReadResponseSchema,
  description:
    'Tombstones this row; the slug falls back to the tier above, so deleting a tenant row resets it to the inherited email.',
});
