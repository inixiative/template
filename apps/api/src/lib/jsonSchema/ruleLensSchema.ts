/**
 * @atlas
 * @kind schema
 * @partOf primitive:routeTemplates
 * @uses none
 */
import { z } from '@hono/zod-openapi';

/** What a rule editor is drawn from: what a rule may read, the rows its sources name, and what each is called. */
export const ruleLensSchema = z.object({
  source: z
    .object({ maps: z.record(z.string(), z.unknown()), mapName: z.string(), model: z.string() })
    .loose(),
  sourceValues: z.array(z.unknown()),
  decoration: z.object({
    facets: z.array(z.unknown()),
    models: z.record(z.string(), z.array(z.unknown())).optional(),
    labels: z.record(z.string(), z.unknown()).optional(),
  }),
});
