/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { polymorphismConfigForModel } from '@template/db/registries/falsePolymorphism';
import type { ModelName } from '@template/db/utils/modelNames';
import { polymorphicArmRelation } from '@template/db/utils/polymorphicArmKeys';
import { relationsOfModel } from '@template/db/utils/prismaMapRelations';
import { has } from 'lodash-es';

/** The relation a child reaches its owner through, and the axis naming the owner's kind when it is polymorphic. */
export const relationToOwnerOrThrow = (
  child: ModelName,
  owner: ModelName,
): { relation: string; axisField?: string } => {
  const axes =
    polymorphismConfigForModel(child)?.axes.filter(({ fkMap }) => has(fkMap, owner)) ?? [];
  const axis = axes.find(({ field }) => field === 'ownerModel') ?? axes[0];
  if (axis && (axis.field === 'ownerModel' || axes.length === 1))
    return {
      relation: polymorphicArmRelation(child, axis.field, owner).field,
      axisField: axis.field,
    };

  const relations = relationsOfModel(child).filter(
    ({ targetModel, foreignKey }) => foreignKey && targetModel === owner,
  );
  if (relations.length !== 1)
    throw new Error(`${child} has ${relations.length} relations to ${owner}, so none is its owner`);
  return { relation: relations[0].field };
};
