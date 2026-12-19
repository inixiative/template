/**
 * @atlas
 * @kind validator
 * @partOf primitive:authz
 * @uses none
 */
import { type Lens, type LensNarrowing, validateNarrowing } from '@inixiative/json-rules';
import { lensPathsThatDropId } from '@template/permissions/lens/lensPathsThatDropId';
import { z } from 'zod';

const fields = z.array(z.string());
const selection = z.strictObject({ picks: fields.optional(), omits: fields.optional() });
const node: z.ZodType = z.lazy(() =>
  selection.extend({
    where: z.union([z.boolean(), z.record(z.string(), z.unknown())]).optional(),
    relations: z.record(z.string(), node).optional(),
    sources: z.record(z.string(), z.unknown()).optional(),
    enumPicks: z.record(z.string(), fields).optional(),
    enumOmits: z.record(z.string(), fields).optional(),
    orderBy: z.array(z.unknown()).optional(),
  }),
);
const defaults = z.strictObject({
  models: z.record(z.string(), node).optional(),
  enums: z.record(z.string(), selection).optional(),
});
const layer = z.strictObject({
  root: node.optional(),
  mapDefaults: z.record(z.string(), defaults).optional(),
});

const malformed = (detail: string) => ({
  error: `The entitlement lens is not a valid narrowing: ${detail}`,
});

export const parseEntitlementLens = (
  base: Lens,
  value: unknown,
): { narrowing: LensNarrowing } | { error: string } => {
  const parsed = layer.safeParse(value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const detail =
      issue.code === 'invalid_type' && issue.expected === 'object'
        ? 'not an object'
        : issue.message;
    return malformed(issue.path.length ? `${issue.path.join('.')}: ${detail}` : detail);
  }
  const narrowing: LensNarrowing = {
    parent: base,
    ...(parsed.data as Omit<LensNarrowing, 'parent'>),
  };
  try {
    const { ok, errors } = validateNarrowing(narrowing);
    if (!ok) return malformed(errors.map(({ path, message }) => `${path}: ${message}`).join('; '));
    const dropping = lensPathsThatDropId(narrowing);
    if (dropping.length)
      return {
        error: `An entitlement lens always keeps id: ${dropping.join(', ')} does not show it`,
      };
    return { narrowing };
  } catch {
    return malformed('a narrowing in it is not an object');
  }
};
