/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { separatedKey } from '@inixiative/field-map';
import type { Prisma } from '@template/db';
import { EntitlementResourceModel } from '@template/db/generated/client/enums';
import { accessorOfResource, toModelName } from '@template/db/utils/modelNames';
import type { EntitlementCandidate } from '@template/permissions/rebac';

const ENTITLEMENT_RESOURCE_MODELS = new Set<string>(Object.values(EntitlementResourceModel));

export type EntitlementCandidateTuple = {
  resource: EntitlementResourceModel;
  actions: string[];
  sourceModel: EntitlementResourceModel;
  sourceId: string;
  sourcePath: string | null;
};

const toEntitlementResourceModel = (resource: string): EntitlementResourceModel | null => {
  const modelName = toModelName(accessorOfResource(resource));
  return ENTITLEMENT_RESOURCE_MODELS.has(modelName)
    ? (modelName as EntitlementResourceModel)
    : null;
};

/**
 * Collapse `admittedActors` `entitlementCandidates` into deduplicated intact
 * `(resource, sourceModel, sourceId, sourcePath)` tuples with unioned `actions`.
 * Never separates `sourceId` and `sourcePath` into independent lists (which would create
 * cross-product false combinations).
 */
export const collapseEntitlementCandidates = (
  candidates: readonly EntitlementCandidate[],
): EntitlementCandidateTuple[] => {
  const byTuple = new Map<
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
    const resource = toEntitlementResourceModel(candidate.resource);
    if (!resource || candidate.actions.length === 0) continue;

    for (const anchor of candidate.anchors) {
      const sourceModel = toEntitlementResourceModel(anchor.resource);
      if (!sourceModel) continue;
      const sourcePath = anchor.path ?? null;
      const key = separatedKey(
        resource,
        sourceModel,
        JSON.stringify(anchor.id),
        sourcePath === null ? 'N' : `P:${sourcePath}`,
      );
      let entry = byTuple.get(key);
      if (!entry) {
        entry = {
          resource,
          actions: new Set(),
          sourceModel,
          sourceId: anchor.id,
          sourcePath,
        };
        byTuple.set(key, entry);
      }
      for (const action of candidate.actions) entry.actions.add(action);
    }
  }

  return [...byTuple.values()].map(({ resource, actions, sourceModel, sourceId, sourcePath }) => ({
    resource,
    actions: [...actions],
    sourceModel,
    sourceId,
    sourcePath,
  }));
};

/** Build a single Prisma `where` matching any collapsed intact candidate tuple. */
export const entitlementCandidatesWhere = (
  tuples: readonly EntitlementCandidateTuple[],
): Prisma.EntitlementWhereInput | null => {
  if (tuples.length === 0) return null;
  return {
    OR: tuples.map(({ resource, actions, sourceModel, sourceId, sourcePath }) => ({
      resource,
      actions: { hasSome: actions },
      sourceModel,
      sourceId,
      sourcePath,
    })),
  };
};
