/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */

import { actionRoute } from '#/lib/routeTemplates';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';
import { emailDraftBodySchema } from '#/modules/emailTemplate/schemas/emailDraft.schema';
import { emailTemplatePreviewResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplatePreview.schema';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const mePreviewEmailTemplateRoute = actionRoute({
  model: Modules.me,
  submodel: Modules.emailTemplate,
  action: 'preview',
  bodySchema: emailDraftBodySchema,
  responseSchema: emailTemplatePreviewResponseSchema,
  middleware: [validateSubmodelPermission('create')],
  description:
    'Renders an unsaved draft for you with sample data and runs preflight on that render: the html, the subject, the inbox line and each finding placed on the draft. Nothing is saved.',
  skipId: true,
  tags: [OpenApiTags.me, OpenApiTags.emailTemplate],
});
