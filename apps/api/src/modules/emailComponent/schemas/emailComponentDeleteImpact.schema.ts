/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { z } from '@hono/zod-openapi';

export const emailComponentDeleteImpactResponseSchema = z
  .object({
    fallbackTemplateCount: z.number().int().nonnegative(),
    degradedTemplateCount: z.number().int().nonnegative(),
  })
  .openapi('EmailComponentDeleteImpactResponse');
