/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { z } from '@hono/zod-openapi';
import { EmailTemplateScalarInputSchema } from '@template/db';
import { emailPreviewSampleDataSchema } from '#/modules/emailTemplate/schemas/emailPreviewSampleData.schema';

export const emailDraftBodySchema = EmailTemplateScalarInputSchema.pick({
  slug: true,
  locale: true,
  kind: true,
  mjml: true,
  subject: true,
})
  .partial({ slug: true, kind: true, subject: true })
  .extend({
    locale: z.string().default('en'),
    sampleData: emailPreviewSampleDataSchema.optional(),
  })
  .openapi('EmailDraftBody');
