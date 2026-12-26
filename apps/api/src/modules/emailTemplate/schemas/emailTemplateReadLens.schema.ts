/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { z } from '@hono/zod-openapi';
import { EmailTemplateScalarSchema } from '@template/db';
import { SLUG_PATTERN } from '@template/email/render/blockTags';

export const emailTemplateReadLensQuerySchema = z
  .object({
    slug: z.string().regex(SLUG_PATTERN),
    locale: z.string().default('en'),
  })
  .openapi('EmailTemplateReadLensQuery');

export const adminEmailTemplateReadLensQuerySchema = emailTemplateReadLensQuerySchema
  .extend({
    ownerModel: EmailTemplateScalarSchema.shape.ownerModel.default('default'),
    organizationId: z.string().optional(),
    spaceId: z.string().optional(),
    userId: z.string().optional(),
  })
  .openapi('AdminEmailTemplateReadLensQuery');
