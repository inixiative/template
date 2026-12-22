/**
 * @atlas
 * @kind schema
 * @partOf infrastructure:prisma
 * @uses none
 */
import { z } from '@hono/zod-openapi';

const modelCountMapSchema = z.record(z.string(), z.number().int().nonnegative());

export const deleteImpactResponseSchema = z
  .object({
    removed: modelCountMapSchema,
    closed: modelCountMapSchema,
    degraded: modelCountMapSchema,
    references: modelCountMapSchema,
    truncated: z.boolean().optional(),
  })
  .openapi('DeleteImpactResponse');

export type DeleteImpact = z.infer<typeof deleteImpactResponseSchema>;
