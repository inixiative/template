/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { polymorphismConfigForModel } from '@template/db/registries/falsePolymorphism';
import { isArmColumns } from '@template/db/registries/polymorphicAxisPointsAt';
import type { ModelName } from '@template/db/utils/modelNames';
import { has } from 'lodash-es';

/** The side whose relation points at this model through exactly these local columns. */
export const polymorphicAxisOfRelation = (
  child: ModelName,
  parent: string,
  fromFields: readonly string[],
) =>
  polymorphismConfigForModel(child)?.axes.find(
    (candidate) =>
      has(candidate.fkMap, parent) && isArmColumns(child, candidate.field, parent, fromFields),
  );
