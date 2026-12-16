/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses primitive:authz, infrastructure:prisma
 */
import {
  type AccessorName,
  isAccessorName,
  parentEdgeOf,
  polymorphicArmRelation,
  polymorphicAxis,
  resourceOfModel,
  toModelName,
} from '@template/db';
import { pseudoRecordsBelowAnchor, schemaMap } from '@template/permissions/rebac';
import type { Context } from 'hono';
import type { AppEnv } from '#/types/appEnv';

export type SubmodelPseudoRecord = {
  submodel: AccessorName;
  pseudoRecord: Record<string, unknown>;
};

const submodelAnchorEdge = (
  submodel: AccessorName,
  ownerType: AccessorName,
): { relationName: string; discriminatorField: string } => {
  const submodelName = toModelName(submodel);
  const ownerModelName = toModelName(ownerType);
  const edge = parentEdgeOf(submodelName);
  if (edge && 'axis' in edge) {
    if (!(ownerModelName in polymorphicAxis(submodelName, edge.axis).fkMap)) {
      throw new Error(`${submodel} parent edge '${edge.axis}' has no arm for ${ownerModelName}`);
    }
    return {
      relationName: polymorphicArmRelation(submodelName, edge.axis, ownerModelName).field,
      discriminatorField: edge.axis,
    };
  }
  return { relationName: ownerType, discriminatorField: 'ownerModel' };
};

export const pseudoRecordOfSubmodel = (c: Context<AppEnv>): SubmodelPseudoRecord => {
  const submodel = c.get('routeConfig')?.submodel;
  const owner = c.get('resource') as Record<string, unknown> | null;
  const ownerType = c.get('resourceType');
  if (!submodel || !isAccessorName(submodel) || !owner || !ownerType)
    throw new Error(
      `pseudoRecordOfSubmodel needs a route with a model submodel and a loaded owner (got submodel ${submodel}, owner ${ownerType})`,
    );

  const { relationName, discriminatorField } = submodelAnchorEdge(submodel, ownerType);
  const [pseudoRecord] = pseudoRecordsBelowAnchor(
    schemaMap,
    resourceOfModel(submodel),
    relationName,
    resourceOfModel(ownerType),
    owner,
    { field: discriminatorField, operator: 'equals', value: toModelName(ownerType) },
  );
  if (!pseudoRecord) throw new Error(`${submodel} has no pseudo record under ${ownerType}`);
  return { submodel, pseudoRecord };
};
