/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { EmailTemplateScalarInputSchema } from '@template/db';

export const emailTemplateTenantRuleSurfaceBodySchema = EmailTemplateScalarInputSchema.pick({
  slug: true,
  locale: true,
})
  .partial({ locale: true })
  .openapi('EmailTemplateTenantRuleSurfaceBody');
