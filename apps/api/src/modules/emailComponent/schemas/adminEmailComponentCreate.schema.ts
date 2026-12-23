/**
 * @atlas
 * @kind schema
 * @partOf feature:email, superadmin
 * @uses none
 */
import { z } from '@hono/zod-openapi';
import { EmailComponentScalarInputSchema, EmailComponentScalarSchema } from '@template/db';
import { SLUG_PATTERN } from '@template/email/render/blockTags';

export const adminEmailComponentCreateBodySchema = EmailComponentScalarInputSchema.pick({
  slug: true,
  locale: true,
  mjml: true,
  inheritToSpaces: true,
  ownerModel: true,
  organizationId: true,
  spaceId: true,
  userId: true,
})
  .partial({ inheritToSpaces: true })
  .extend({
    slug: z.string().regex(SLUG_PATTERN),
    locale: z.string().default('en'),
    ownerModel: EmailComponentScalarSchema.shape.ownerModel.default('default'),
  })
  .openapi('AdminEmailComponentCreateBody');
