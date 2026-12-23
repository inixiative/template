/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { z } from '@hono/zod-openapi';
import { EmailTemplateScalarInputSchema } from '@template/db';
import { SLUG_PATTERN } from '@template/email/render/blockTags';

export const emailTemplateCreateBodySchema = EmailTemplateScalarInputSchema.pick({
  slug: true,
  name: true,
  locale: true,
  kind: true,
  subject: true,
  mjml: true,
  inheritToSpaces: true,
})
  .partial({ kind: true, inheritToSpaces: true })
  .extend({
    slug: z.string().regex(SLUG_PATTERN),
    locale: z.string().default('en'),
  })
  .openapi('EmailTemplateCreateBody');
