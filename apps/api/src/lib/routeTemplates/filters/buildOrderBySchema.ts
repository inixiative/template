/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses infrastructure:prisma
 */
import { z } from '@hono/zod-openapi';
import type { LensNarrowing } from '@inixiative/json-rules';
import { type OrderablePathsOptions, orderablePaths } from '@template/db/lens';
import { formatOrderByItem } from '@template/shared/orderBy';
import { castArray } from '@template/shared/utils/castArray';

// orderBy scoped to the lens's orderable fields: an enum of `<field>:asc|desc`
// (single or array). orderablePaths already excludes to-many + Json/Bytes (and
// nested/nullable/list fields in cursor mode).
// castArray normalizes a single value → array so the runtime always receives a
// list (matches orderByRequestSchema; parseOrderBy maps over it).
export const buildOrderBySchema = (filterLens: LensNarrowing, options?: OrderablePathsOptions) => {
  const paths = orderablePaths(filterLens, options);
  if (!paths.length) return undefined;

  const values = paths.flatMap((field) => [
    formatOrderByItem({ field, direction: 'asc' }),
    formatOrderByItem({ field, direction: 'desc' }),
  ]) as [string, ...string[]];
  const item = z.enum(values);
  return z
    .union([z.array(item), item])
    .transform((val) => castArray(val))
    .optional()
    .openapi({ param: { in: 'query' }, example: [values[0]] });
};
