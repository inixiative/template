/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { readRoute } from '#/lib/routeTemplates';
import { emailTemplateInfoResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplateInfoResponseSchema';
import { Modules } from '#/modules/modules';

export const emailTemplateInfoRoute = readRoute({
  model: Modules.emailTemplate,
  action: 'info',
  skipId: true,
  responseSchema: emailTemplateInfoResponseSchema,
  description:
    'Static email template grammar, communication kinds, owner tiers, built-in system tokens, default recipient fields, and pointers to the authenticated per-owner `lens` endpoints for per-slug lenses and owner-scoped `sourceValues`. Public endpoint.',
});
