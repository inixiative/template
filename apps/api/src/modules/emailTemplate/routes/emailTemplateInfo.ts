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
  public: true,
  static: true,
  skipId: true,
  responseSchema: emailTemplateInfoResponseSchema,
  description:
    'Static email template grammar, communication kinds, owner tiers, registered slugs, system tokens, default recipient fields, and preflight codes. For a per-slug narrowed lens and owner-scoped `sourceValues`, call the authenticated `GET` lens route for your scope (`meReadLensEmailTemplate`, `organizationReadLensEmailTemplate`, `spaceReadLensEmailTemplate`, or `adminEmailTemplateReadLens`). Public endpoint.',
});
