/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { modelOf } from '@inixiative/field-map';
import { prismaMap } from '@template/db/generated/prismaMap';
import { dualPolymorphismIdColumns } from '@template/db/registries/dualPolymorphismIds';
import type { ModelName } from '@template/db/utils/modelNames';
import { uniq } from 'es-toolkit';

/** Every column of a model that holds another row's id, the dual polymorphism ids included. */
export const foreignKeyColumns = (model: string): string[] =>
  uniq([
    ...Object.values(modelOf(prismaMap, model)?.fields ?? {}).flatMap((field) =>
      field.kind === 'object' ? (field.fromFields ?? []) : [],
    ),
    ...dualPolymorphismIdColumns(model as ModelName),
  ]);
