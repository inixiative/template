/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { EmailTemplateScalarInputSchema } from '@template/db';

export const emailDraftBodySchema = EmailTemplateScalarInputSchema.pick({
  slug: true,
  locale: true,
  kind: true,
  mjml: true,
  subject: true,
})
  .partial({ slug: true, locale: true, kind: true, subject: true })
  .openapi('EmailDraftBody');
