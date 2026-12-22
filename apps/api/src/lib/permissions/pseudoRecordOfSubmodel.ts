/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses primitive:authz, infrastructure:prisma
 */
import {
  type AccessorName,
  carriedOwnerKeyPairs,
  emptySideKeyColumns,
  isAccessorName,
  polymorphicAxis,
  relationToOwnerOrThrow,
  resourceOfModel,
  toModelName,
} from '@template/db';
import { pseudoRecordsBelowAnchor, schemaMap } from '@template/permissions/rebac';
import type { Context } from 'hono';
import { keyBy, mapValues } from 'lodash-es';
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

  const axis = axisField ? polymorphicAxis(submodelName, axisField) : null;
  const emptyOwnerKeys = axis ? emptySideKeyColumns(axis) : {};
  const carriedOwnerKeys = axis
    ? mapValues(
        keyBy(carriedOwnerKeyPairs(submodelName, axis, ownerModel), 'column'),
        ({ carriedKey }) => owner[carriedKey] ?? null,
      )
    : {};

  return { submodel, pseudoRecord: { ...emptyOwnerKeys, ...pseudoRecord, ...carriedOwnerKeys } };
};
