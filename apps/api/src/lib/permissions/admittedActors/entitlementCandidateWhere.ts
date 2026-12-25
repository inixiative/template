/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { separatedKey } from '@inixiative/field-map';
import type { Prisma } from '@template/db';
import type { EntitlementResourceModel } from '@template/db/generated/client/enums';
import { modelOfResource } from '@template/db/utils/modelNames';
import { isEntitlementResourceModel } from '@template/permissions';
import type { EntitlementCandidate } from '@template/permissions/rebac';

const entitlementResourceModelOf = (resource: string): EntitlementResourceModel | null => {
  const modelName = modelOfResource(resource);
  return isEntitlementResourceModel(modelName) ? modelName : null;
};

export const entitlementCandidateWhere = (
  candidates: readonly EntitlementCandidate[],
): Prisma.EntitlementWhereInput | null => {
  const bySourceKey = new Map<
    string,
    {
      resource: EntitlementResourceModel;
      actions: Set<string>;
      sourceModel: EntitlementResourceModel;
      sourceId: string;
      sourcePath: string | null;
    }
  >();

  for (const candidate of candidates) {
    const resource = entitlementResourceModelOf(candidate.resource);
    if (!resource || candidate.actions.length === 0) continue;

    for (const anchor of candidate.anchors) {
      const sourceModel = entitlementResourceModelOf(anchor.resource);
      if (!sourceModel) continue;
      const sourcePath = anchor.path ?? null;
      const key = separatedKey(
        resource,
        sourceModel,
        JSON.stringify(anchor.id),
        sourcePath === null ? 'N' : `P:${sourcePath}`,
      );
      let entry = bySourceKey.get(key);
      if (!entry) {
        entry = {
          resource,
          actions: new Set(),
          sourceModel,
          sourceId: anchor.id,
          sourcePath,
        };
        bySourceKey.set(key, entry);
      }
      for (const action of candidate.actions) entry.actions.add(action);
    }
  }

  if (bySourceKey.size === 0) return null;
  return {
    OR: [...bySourceKey.values()].map(
      ({ resource, actions, sourceModel, sourceId, sourcePath }) => ({
        resource,
        actions: { hasSome: [...actions] },
        sourceModel,
        sourceId,
        sourcePath,
      }),
    ),
  };
};
