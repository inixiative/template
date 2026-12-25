/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { z } from '@hono/zod-openapi';
import { EmailTemplateScalarSchema } from '@template/db';
import { SLUG_PATTERN } from '@template/email/render/blockTags';
import { ruleLensSchema } from '#/lib/jsonSchema/ruleLensSchema';

export const emailTemplateLensQuerySchema = z
  .object({
    slug: z.string().regex(SLUG_PATTERN),
    locale: z.string().default('en'),
  })
  .openapi('EmailTemplateLensQuery');

export const adminEmailTemplateLensQuerySchema = emailTemplateLensQuerySchema
  .extend({
    ownerModel: EmailTemplateScalarSchema.shape.ownerModel.default('default'),
    organizationId: z.string().optional(),
    spaceId: z.string().optional(),
    userId: z.string().optional(),
  })
  .openapi('AdminEmailTemplateLensQuery');

export const emailTemplateLensResponseSchema = ruleLensSchema.openapi('EmailTemplateLens');
