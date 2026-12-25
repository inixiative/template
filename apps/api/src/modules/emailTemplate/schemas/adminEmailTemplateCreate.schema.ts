/**
 * @atlas
 * @kind schema
 * @partOf feature:email, superadmin
 * @uses none
 */
import { z } from '@hono/zod-openapi';
import { EmailTemplateScalarInputSchema, EmailTemplateScalarSchema } from '@template/db';
import { SLUG_PATTERN } from '@template/email/render/blockTags';

export const adminEmailTemplateCreateBodySchema = EmailTemplateScalarInputSchema.pick({
  slug: true,
  name: true,
  locale: true,
  kind: true,
  subject: true,
  mjml: true,
  inheritToSpaces: true,
  ownerModel: true,
  organizationId: true,
  spaceId: true,
  userId: true,
})
  .partial({ kind: true, inheritToSpaces: true })
  .extend({
    slug: z.string().regex(SLUG_PATTERN),
    locale: z.string().default('en'),
    ownerModel: EmailTemplateScalarSchema.shape.ownerModel.default('default'),
  })
  .openapi('AdminEmailTemplateCreateBody');
