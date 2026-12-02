/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { EmailTemplateScalarInputSchema } from '@template/db';

export const emailTemplateCreateBodySchema = EmailTemplateScalarInputSchema.pick({
  slug: true,
  name: true,
  locale: true,
  kind: true,
  subject: true,
  mjml: true,
  inheritToSpaces: true,
})
  .partial({ locale: true, kind: true, inheritToSpaces: true })
  .openapi('EmailTemplateCreateBody');
