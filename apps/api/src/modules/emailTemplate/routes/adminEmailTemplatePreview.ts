/**
 * @atlas
 * @kind route
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { actionRoute, polymorphicBodyRefinement } from '#/lib/routeTemplates';
import {
  adminEmailTemplatePreviewBodySchema,
  emailTemplatePreviewResponseSchema,
} from '#/modules/emailTemplate/schemas/emailTemplatePreview.schema';
import { Modules } from '#/modules/modules';

export const adminEmailTemplatePreviewRoute = actionRoute({
  model: Modules.emailTemplate,
  action: 'preview',
  admin: true,
  skipId: true,
  bodySchema: adminEmailTemplatePreviewBodySchema,
  bodyRefinement: polymorphicBodyRefinement('EmailTemplate', 'ownerModel'),
  responseSchema: emailTemplatePreviewResponseSchema,
  description:
    'Renders an unsaved draft at any owner with sample data and runs preflight on that render: the html, the subject, the inbox line, and each finding (subject, preview text, unsubscribe link, image alt text, tokens that do not resolve, spam-trigger phrases) placed on the draft. Nothing is persisted; saving runs the same checks and refuses a draft with errors.',
});
