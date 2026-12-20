/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses primitive:authz, infrastructure:prisma
 */
import {
  type AccessorName,
  isAccessorName,
  relationsOfModel,
  resourceOfModel,
  toModelName,
} from '@template/db';
import { polymorphicAxisOfRelation } from '@template/db/registries/polymorphicAxisOfRelation';
import { pseudoRecordsBelowAnchor, schemaMap } from '@template/permissions/rebac';
import type { Context } from 'hono';
import type { AppEnv } from '#/types/appEnv';

export type SubmodelPseudoRecord = {
  submodel: AccessorName;
  pseudoRecord: Record<string, unknown>;
};

export type SubmodelOwnerRelation = {
  relation: string;
  axisField?: string;
};

export const resolveSubmodelOwnerRelationOrThrow = (
  submodel: AccessorName,
  ownerType: AccessorName,
): SubmodelOwnerRelation => {
  const submodelModelName = toModelName(submodel);
  const ownerModelName = toModelName(ownerType);
  const forwardRelationsToOwner = relationsOfModel(submodelModelName).filter(
    (relation) => relation.foreignKey !== null && relation.targetAccessor === ownerType,
  );
  const canonicalRelation = forwardRelationsToOwner.find(
    (relation) => relation.field === ownerType,
  );
  if (!canonicalRelation && forwardRelationsToOwner.length !== 1) {
    throw new Error(
      `${submodel} must have a canonical or unique relation to ${ownerType} (found ${forwardRelationsToOwner.length})`,
    );
  }
  const chosenRelation = canonicalRelation ?? forwardRelationsToOwner[0];
  const axis = polymorphicAxisOfRelation(
    submodelModelName,
    ownerModelName,
    Object.values(chosenRelation.foreignKey ?? {}),
  );
  return { relation: chosenRelation.field, axisField: axis?.field };
};

export const pseudoRecordOfSubmodel = (c: Context<AppEnv>): SubmodelPseudoRecord => {
  const submodel = c.get('routeConfig')?.submodel;
  const owner = c.get('resource') as Record<string, unknown> | null;
  const ownerType = c.get('resourceType');
  if (!submodel || !isAccessorName(submodel) || !owner || !ownerType)
    throw new Error(
      `pseudoRecordOfSubmodel needs a route with a model submodel and a loaded owner (got submodel ${submodel}, owner ${ownerType})`,
    );

  const { relation, axisField } = resolveSubmodelOwnerRelationOrThrow(submodel, ownerType);
  const pseudoRecords = pseudoRecordsBelowAnchor(
    schemaMap,
    resourceOfModel(submodel),
    relation,
    resourceOfModel(ownerType),
    owner,
    axisField ? { field: axisField, operator: 'equals', value: toModelName(ownerType) } : undefined,
  );
  if (pseudoRecords.length !== 1) {
    throw new Error(
      `${submodel} must resolve to exactly one pseudo record under ${ownerType} (got ${pseudoRecords.length})`,
    );
  }
  return { submodel, pseudoRecord: pseudoRecords[0] };
};
