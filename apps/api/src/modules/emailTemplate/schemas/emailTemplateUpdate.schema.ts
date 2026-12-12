/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { EmailTemplateScalarInputSchema } from '@template/db';

export const emailTemplateUpdateBodySchema = EmailTemplateScalarInputSchema.pick({
  name: true,
  kind: true,
  subject: true,
  mjml: true,
  inheritToSpaces: true,
})
  .partial()
  .openapi('EmailTemplateUpdateBody');
