/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses infrastructure:prisma
 */
import { z } from '@hono/zod-openapi';
import {
  getLensRoot,
  type LensNarrowing,
  type PathProjection,
  projectLens,
} from '@inixiative/json-rules';
import { omitSensitiveFieldsAndForeignKeys } from '@template/db/lens';
import { FILTER_SOURCE_OPENAPI_KEY, type FilterSource } from '@template/shared/rules';
import { isEmptyObject } from 'es-toolkit';
import { leafFilterSchema } from '#/lib/routeTemplates/filters/filterComponents';

const buildNodeShape = (byPath: PathProjection, nodePath: string): Record<string, z.ZodTypeAny> => {
  const shape: Record<string, z.ZodTypeAny> = {};
  const visit = byPath[nodePath];
  if (!visit) return shape;

  for (const [field, entry] of Object.entries(visit.fields)) {
    if (entry.kind === 'object') {
      const childShape = buildNodeShape(byPath, `${nodePath}.${field}`);
      if (isEmptyObject(childShape)) continue;
      const child = z.object(childShape).strict();
      // to-many → Prisma relation operators; to-one → nest directly.
      shape[field] = (
        entry.isList
          ? z
              .object({ some: child.optional(), every: child.optional(), none: child.optional() })
              .strict()
          : child
      ).optional();
      continue;
    }
    const leaf = leafFilterSchema(visit.model, field, entry);
    if (leaf) {
      const sourced = Object.hasOwn(visit.sources, field);
      const annotated = sourced
        ? leaf.openapi({ [FILTER_SOURCE_OPENAPI_KEY]: { kind: 'endpoint' } satisfies FilterSource })
        : leaf;
      shape[field] = annotated.optional();
    }
  }

  return shape;
};

// Typed, Prisma-`where`-shaped filter schema for a route's filterLens: a nested tree
// of per-kind filter leaves (to-one nested directly, to-many under some/every/none),
// scoped to the lens's narrowed searchable (sensitive fields and foreign keys omitted) fields.
export const buildSearchFieldsSchema = (filterLens: LensNarrowing): z.ZodTypeAny | undefined => {
  const byPath = projectLens(omitSensitiveFieldsAndForeignKeys(filterLens));
  const shape = buildNodeShape(byPath, getLensRoot(filterLens).model);
  if (isEmptyObject(shape)) return undefined;
  // Combinators are advertised exactly one level deep: their children are plain nodes carrying
  // no combinator of their own. The wire accepts a combinator at any node, but a recursive
  // schema cannot be serialized into the OpenAPI doc, so the advertised surface is the bounded
  // unroll. Each extra level multiplies the inlined shape across every read route's doc.
  const node = z.object(shape).strict();
  return z
    .object({ ...shape, AND: z.array(node).optional(), OR: z.array(node).optional() })
    .strict()
    .optional()
    .openapi({ param: { in: 'query' } });
};
