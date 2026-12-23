/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { z } from '@hono/zod-openapi';

export const emailTemplateDeleteImpactResponseSchema = z
  .object({
    overrideTemplateCount: z.number().int().nonnegative(),
  })
  .openapi('EmailTemplateDeleteImpactResponse');
