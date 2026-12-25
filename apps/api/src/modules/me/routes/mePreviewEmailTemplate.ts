/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */

import { actionRoute } from '#/lib/routeTemplates';
import { emailDraftBodySchema } from '#/modules/emailTemplate/schemas/emailDraft.schema';
import { emailTemplatePreviewResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplatePreview.schema';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const mePreviewEmailTemplateRoute = actionRoute({
  model: Modules.me,
  submodel: Modules.emailTemplate,
  submodelPermission: 'create',
  action: 'preview',
  bodySchema: emailDraftBodySchema,
  responseSchema: emailTemplatePreviewResponseSchema,
  description:
    'Renders an unsaved draft for you with sample data and runs preflight on that render: the html, the subject, the inbox line and each finding placed on the draft. Nothing is saved.',
  skipId: true,
  tags: [OpenApiTags.me, OpenApiTags.emailTemplate],
});
