/**
 * @atlas
 * @kind schema
 * @partOf primitive:routeTemplates
 * @uses none
 */
import { z } from '@hono/zod-openapi';
import { sourceValuesSchema } from '#/lib/jsonSchema/sourceValuesResponseSchema';

/** An authoring lens, as `RuleBuilder` takes it: what a rule may read, the rows it may name, and the picker's presets and labels. */
export const lensResponseSchema = z
  .object({
    source: z
      .object({ maps: z.record(z.string(), z.unknown()), mapName: z.string(), model: z.string() })
      .loose(),
    sourceValues: z.array(sourceValuesSchema),
    decoration: z.object({
      facets: z.array(z.unknown()),
      models: z.record(z.string(), z.array(z.unknown())).optional(),
      labels: z.record(z.string(), z.unknown()).optional(),
    }),
  })
  .openapi('LensResponse');
