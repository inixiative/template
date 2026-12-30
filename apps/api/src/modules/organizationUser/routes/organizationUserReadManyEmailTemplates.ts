/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { emailTemplateReadResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplateRead.schema';
import { Modules } from '#/modules/modules';

export const organizationUserReadManyEmailTemplatesRoute = readRoute({
  model: Modules.organizationUser,
  submodel: Modules.emailTemplate,
  submodelPermission: 'read',
  many: true,
  paginate: true,
  filterLens: { parent: lensFor('EmailTemplate') },
  responseSchema: emailTemplateReadResponseSchema,
  description:
    'The emails this organization member can send: their own rows and the rows inherited from the user chain above.',
});
