/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses primitive:authz, infrastructure:prisma
 */
import {
  type AccessorName,
  type AncestorOwnerLookup,
  emptySideKeyColumns,
  fetchCachedRecordWithTargetEntitlements,
  isAccessorName,
  polymorphicAxis,
  relationToOwnerOrThrow,
  resourceOfModel,
  toAccessor,
  toModelName,
} from '@template/db';
import { pseudoRecordsBelowAnchor, schemaMap } from '@template/permissions/rebac';
import type { Context } from 'hono';
import type { AppEnv } from '#/types/appEnv';

export type SubmodelPseudoRecord = {
  submodel: AccessorName;
  pseudoRecord: Record<string, unknown>;
};

export const pseudoRecordOfSubmodel = (c: Context<AppEnv>): SubmodelPseudoRecord => {
  const submodel = c.get('routeConfig')?.submodel;
  const owner = c.get('resource') as Record<string, unknown> | null;
  const ownerType = c.get('resourceType');
  if (!submodel || !isAccessorName(submodel) || !owner || !ownerType)
    throw new Error(
      `pseudoRecordOfSubmodel needs a route with a model submodel and a loaded owner (got submodel ${submodel}, owner ${ownerType})`,
    );

  const submodelName = toModelName(submodel);
  const ownerModel = toModelName(ownerType);
  const { relation, axisField } = relationToOwnerOrThrow(submodelName, ownerModel);
  const [pseudoRecord] = pseudoRecordsBelowAnchor(
    schemaMap,
    resourceOfModel(submodel),
    relation,
    resourceOfModel(ownerType),
    owner,
    axisField ? { field: axisField, operator: 'equals', value: ownerModel } : undefined,
  );
  if (!pseudoRecord) throw new Error(`${submodel} has no pseudo record under ${ownerType}`);

  const emptyOwnerKeys = axisField
    ? emptySideKeyColumns(polymorphicAxis(submodelName, axisField))
    : {};

  return { submodel, pseudoRecord: { ...emptyOwnerKeys, ...pseudoRecord } };
};

export const ancestorOwnerLookupForContext = (c: Context<AppEnv>): AncestorOwnerLookup => {
  const loadedOwner = c.get('resource') as Record<string, unknown> | null;
  const loadedOwnerType = c.get('resourceType');
  const loadedOwnerModel = loadedOwnerType ? toModelName(loadedOwnerType) : null;

  return (model, id) => {
    if (loadedOwner && model === loadedOwnerModel && loadedOwner.id === id) return loadedOwner;
    return fetchCachedRecordWithTargetEntitlements(toAccessor(model), id);
  };
};
