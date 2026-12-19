/**
 * @atlas
 * @kind validator
 * @partOf primitive:authz
 * @uses none
 */
import type { Lens } from '@inixiative/json-rules';
import { isCleared } from '@template/db';
import type { EntitlementResourceModel } from '@template/db/generated/client/enums';
import { lensFor } from '@template/db/lens';
import { parseEntitlementLens } from '@template/permissions/rebac/parseEntitlementLens';
import { makeError } from '#/lib/errors';

export const validateEntitlementLens = (
  {
    resource,
    lens,
  }: {
    resource: EntitlementResourceModel;
    lens?: unknown;
  },
  baseLensOf: (resource: EntitlementResourceModel) => Lens | null = lensFor,
): void => {
  if (isCleared(lens)) return;
  const base = baseLensOf(resource);
  if (!base)
    throw makeError({
      status: 422,
      message: `The entitlement lens is not a valid narrowing: ${resource} takes no lens`,
    });
  const result = parseEntitlementLens(base, lens);
  if ('error' in result) throw makeError({ status: 422, message: result.error });
};
