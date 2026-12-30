/**
 * @atlas
 * @kind schema
 * @partOf primitive:routeTemplates
 * @uses none
 */
import { z } from '@hono/zod-openapi';
import type { SourceValues } from '@inixiative/json-rules';

export const sourceOptionSchema = z.object({
  value: z.string(),
  label: z.string().optional(),
  groups: z.array(z.string()).optional(),
});

export const sourceValuesSchema = z
  .object({
    path: z.string(),
    mapName: z.string(),
    model: z.string(),
    field: z.string(),
    options: z.array(sourceOptionSchema).readonly(),
  })
  .openapi('SourceValues') satisfies z.ZodType<SourceValues>;

export const filterSourceEntrySchema = z
  .object({
    key: z.string(),
    options: z.array(sourceOptionSchema).readonly(),
  })
  .openapi('FilterSourceEntry');

export const filterSourcesResponseSchema = z
  .object({
    sources: z.array(filterSourceEntrySchema),
  })
  .openapi('FilterSourcesResponse');
