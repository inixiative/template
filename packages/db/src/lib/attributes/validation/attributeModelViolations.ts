/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { type IndexEntry, modelOf } from '@inixiative/field-map';
import { prismaMap } from '@template/db/generated/prismaMap';
import { ATTRIBUTE_MODELS } from '@template/db/lib/attributes/registry';
import type { AttributeModelConfig } from '@template/db/lib/attributes/types';
import { checkAttributeColumns } from '@template/db/lib/attributes/validation/checkAttributeColumns';
import { checkAttributeIndexes } from '@template/db/lib/attributes/validation/checkAttributeIndexes';
import { toModelName } from '@template/db/utils/modelNames';

export type ValidateAttributeModelsOptions = {
  models?: Record<string, AttributeModelConfig>;
  indexesByModel?: Record<string, readonly IndexEntry[]>;
};

/**
 * Every column and index an `ATTRIBUTE_MODELS` model is missing, read from `prismaMap`, without throwing.
 * Mirrors `hardDeleteOnTombstoneViolations` for tests and diagnostics.
 */
export const attributeModelViolations = ({
  models = ATTRIBUTE_MODELS,
  indexesByModel,
}: ValidateAttributeModelsOptions = {}): string[] =>
  Object.entries(models).flatMap(([accessorName, config]) => {
    const modelName = toModelName(config.model);
    const model = modelOf(prismaMap, modelName);
    if (!model) return [`${accessorName}: Prisma model '${modelName}' does not exist in prismaMap`];

    return [
      ...checkAttributeColumns(modelName, config),
      ...checkAttributeIndexes(
        modelName,
        config,
        indexesByModel?.[modelName] ?? model.indexes ?? [],
      ),
    ];
  });
