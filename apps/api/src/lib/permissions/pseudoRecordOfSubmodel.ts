/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses primitive:authz, infrastructure:prisma
 */
import { type AccessorName, isAccessorName, resourceOfModel, toModelName } from '@template/db';
import { polymorphicAxisOfRelation } from '@template/db/registries/polymorphicAxisOfRelation';
import { relationsOfModel } from '@template/db/utils/prismaMapRelations';
import { pseudoRecordsBelowAnchor, schemaMap } from '@template/permissions/rebac';
import type { Context } from 'hono';
import type { AppEnv } from '#/types/appEnv';

export type SubmodelPseudoRecord = {
  submodel: AccessorName;
  pseudoRecord: Record<string, unknown>;
};

export type SubmodelPlacement = {
  relation: string;
  axisField?: string;
};

export const resolveSubmodelPlacement = (
  submodel: AccessorName,
  ownerType: AccessorName,
): SubmodelPlacement => {
  const submodelName = toModelName(submodel);
  const ownerModel = toModelName(ownerType);
  const forwardToOwner = relationsOfModel(submodelName).filter(
    (relation) => relation.foreignKey !== null && relation.targetAccessor === ownerType,
  );
  const canonical = forwardToOwner.find((relation) => relation.field === ownerType);
  if (!canonical && forwardToOwner.length !== 1) {
    throw new Error(
      `${submodel} must have a canonical or unique relation to ${ownerType} (found ${forwardToOwner.length})`,
    );
  }
  const chosen = canonical ?? forwardToOwner[0];
  const axis = polymorphicAxisOfRelation(
    submodelName,
    ownerModel,
    Object.values(chosen.foreignKey ?? {}),
  );
  return { relation: chosen.field, axisField: axis?.field };
};

export const pseudoRecordOfSubmodel = (c: Context<AppEnv>): SubmodelPseudoRecord => {
  const submodel = c.get('routeConfig')?.submodel;
  const owner = c.get('resource') as Record<string, unknown> | null;
  const ownerType = c.get('resourceType');
  if (!submodel || !isAccessorName(submodel) || !owner || !ownerType)
    throw new Error(
      `pseudoRecordOfSubmodel needs a route with a model submodel and a loaded owner (got submodel ${submodel}, owner ${ownerType})`,
    );

  const { relation, axisField } = resolveSubmodelPlacement(submodel, ownerType);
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
