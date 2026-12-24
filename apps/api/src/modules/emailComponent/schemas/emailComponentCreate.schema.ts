/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { z } from '@hono/zod-openapi';
import { EmailComponentScalarInputSchema } from '@template/db';
import { SLUG_PATTERN } from '@template/email/render/blockTags';

export const emailComponentCreateBodySchema = EmailComponentScalarInputSchema.pick({
  slug: true,
  locale: true,
  mjml: true,
  inheritToSpaces: true,
})
  .partial({ inheritToSpaces: true })
  .extend({
    slug: z.string().regex(SLUG_PATTERN),
    locale: z.string().default('en'),
  })
  .openapi('EmailComponentCreateBody');
