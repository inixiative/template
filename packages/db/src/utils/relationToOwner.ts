/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { ownerAxisField } from '@template/db/registries/ancestorOwnerColumns';
import { polymorphicAxisOfRelation } from '@template/db/registries/polymorphicAxisOfRelation';
import type { ModelName } from '@template/db/utils/modelNames';
import { relationsOfModel } from '@template/db/utils/prismaMapRelations';

/** The relation a child reaches its owner through, and the axis naming the owner's kind when it is polymorphic. */
export const relationToOwner = (
  child: ModelName,
  owner: ModelName,
): { relation: string; axisField?: string } => {
  const relations = relationsOfModel(child)
    .filter(({ targetModel, foreignKey }) => foreignKey && targetModel === owner)
    .map(({ field, foreignKey }) => ({
      relation: field,
      axisField: polymorphicAxisOfRelation(child, owner, Object.values(foreignKey ?? {}))?.field,
    }));
  if (relations.length === 1) return relations[0];

  const onOwnerAxis = relations.find(({ axisField }) => axisField === ownerAxisField);
  if (onOwnerAxis) return onOwnerAxis;

  const onPolymorphicAxis = relations.filter(({ axisField }) => Boolean(axisField));
  if (onPolymorphicAxis.length === 1) return onPolymorphicAxis[0];

  throw new Error(`${child} has ${relations.length} relations to ${owner}, so none is its owner`);
};
