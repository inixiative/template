/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */

import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { validatePermission } from '#/middleware/validations/validatePermission';
import { emailTemplateLibraryRowSchema } from '#/modules/emailTemplate/schemas/emailTemplateRead.schema';
import { Modules } from '#/modules/modules';

export const organizationReadManyEmailTemplatesRoute = readRoute({
  model: Modules.organization,
  submodel: Modules.emailTemplate,
  many: true,
  paginate: true,
  filterLens: { parent: lensFor('EmailTemplate') },
  responseSchema: emailTemplateLibraryRowSchema,
  middleware: [validatePermission('read')],
  description:
    'The emails this organization can send: its own rows and the rows it inherits from the tiers above, each tagged own or inherited.',
});
