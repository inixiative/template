/**
 * @atlas
 * @kind schema
 * @partOf primitive:routeTemplates
 * @uses none
 */
import { z } from '@hono/zod-openapi';

export const sourceOptionSchema = z.object({
  value: z.unknown(),
  label: z.string().optional(),
  groups: z.array(z.string()).optional(),
});

export const sourceValuesSchema = z
  .object({
    path: z.string(),
    mapName: z.string(),
    model: z.string(),
    field: z.string(),
    label: z.string().optional(),
    groupBy: z.array(z.string()).readonly().optional(),
    options: z.array(sourceOptionSchema).readonly(),
  })
  .openapi('SourceValues');

export const sourceValuesResponseSchema = z
  .array(sourceValuesSchema)
  .openapi('SourceValuesResponse');
