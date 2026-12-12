/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { EmailTemplateScalarInputSchema } from '@template/db';

export const emailTemplateOwnerRuleSurfaceBodySchema = EmailTemplateScalarInputSchema.pick({
  slug: true,
  locale: true,
})
  .partial({ locale: true })
  .openapi('EmailTemplateOwnerRuleSurfaceBody');
