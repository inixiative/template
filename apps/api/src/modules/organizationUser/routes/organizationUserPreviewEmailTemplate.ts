/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { actionRoute } from '#/lib/routeTemplates';
import { emailDraftBodySchema } from '#/modules/emailTemplate/schemas/emailDraft.schema';
import { emailTemplatePreviewResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplatePreview.schema';
import { Modules } from '#/modules/modules';

export const organizationUserPreviewEmailTemplateRoute = actionRoute({
  model: Modules.organizationUser,
  submodel: Modules.emailTemplate,
  submodelPermission: 'create',
  action: 'preview',
  bodySchema: emailDraftBodySchema,
  responseSchema: emailTemplatePreviewResponseSchema,
  description:
    'Renders an unsaved draft for this organization member with sample data and runs preflight on that render: the html, the subject, the inbox line and each finding placed on the draft. Nothing is saved.',
});
