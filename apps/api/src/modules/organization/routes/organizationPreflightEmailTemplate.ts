/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */

import { actionRoute } from '#/lib/routeTemplates';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';
import { emailDraftBodySchema } from '#/modules/emailTemplate/schemas/emailDraft.schema';
import { emailTemplatePreflightResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplatePreflight.schema';
import { Modules } from '#/modules/modules';

export const organizationPreflightEmailTemplateRoute = actionRoute({
  model: Modules.organization,
  submodel: Modules.emailTemplate,
  action: 'preflight',
  bodySchema: emailDraftBodySchema,
  responseSchema: emailTemplatePreflightResponseSchema,
  middleware: [validateSubmodelPermission('create')],
  description:
    'Deliverability preflight for an unsaved draft of this organization: findings located on the draft that was sent. Nothing is saved.',
});
