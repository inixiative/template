/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { dualPolymorphismIdColumns } from '@template/db/registries/dualPolymorphismIds';
import type { ModelName } from '@template/db/utils/modelNames';
import { relationsOfModel } from '@template/db/utils/prismaMapRelations';
import { uniq } from 'es-toolkit';

/** A model's foreign key columns and its dual polymorphism ids. */
export const foreignKeyColumns = (model: ModelName): string[] =>
  uniq([
    ...relationsOfModel(model).flatMap(({ foreignKey }) => Object.values(foreignKey ?? {})),
    ...dualPolymorphismIdColumns(model),
  ]);
