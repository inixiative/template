/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { z } from '@hono/zod-openapi';
import { EmailTemplateScalarSchema } from '@template/db';
import { SLUG_PATTERN } from '@template/email/render/blockTags';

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

export const emailTemplateLensResponseSchema = z
  .object({
    source: z
      .object({ maps: z.record(z.string(), z.unknown()), mapName: z.string(), model: z.string() })
      .passthrough(),
    sourceValues: z.array(z.unknown()),
    decoration: z.object({ facets: z.array(z.object({ path: z.string(), label: z.string() })) }),
  })
  .openapi('EmailTemplateLens');
