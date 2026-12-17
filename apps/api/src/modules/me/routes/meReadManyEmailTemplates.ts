/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */

import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { validatePermission } from '#/middleware/validations/validatePermission';
import { emailTemplateLibraryRowSchema } from '#/modules/emailTemplate/schemas/emailTemplateRead.schema';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meReadManyEmailTemplatesRoute = readRoute({
  model: Modules.me,
  submodel: Modules.emailTemplate,
  many: true,
  paginate: true,
  filterLens: { parent: lensFor('EmailTemplate') },
  responseSchema: emailTemplateLibraryRowSchema,
  middleware: [validatePermission('read')],
  description:
    'The emails you can send: your own rows and the rows inherited from the default tier, each tagged own or inherited.',
  skipId: true,
  tags: [OpenApiTags.me, OpenApiTags.emailTemplate],
});
