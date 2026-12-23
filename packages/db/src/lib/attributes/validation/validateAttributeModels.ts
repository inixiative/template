/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { modelOf } from '@inixiative/field-map';
import { prismaMap } from '@template/db/generated/prismaMap';
import { ATTRIBUTE_MODELS } from '@template/db/lib/attributes/registry';
import type { AttributeModelConfig } from '@template/db/lib/attributes/types';
import { checkAttributeColumns } from '@template/db/lib/attributes/validation/checkAttributeColumns';
import { checkAttributeIndexes } from '@template/db/lib/attributes/validation/checkAttributeIndexes';
import { toModelName } from '@template/db/utils/modelNames';
import { throwCollectedErrors } from '@template/shared/utils';

export type ValidateAttributeModelsOptions = {
  models?: Record<string, AttributeModelConfig>;
};

export const validateAttributeModels = ({
  models = ATTRIBUTE_MODELS,
}: ValidateAttributeModelsOptions = {}): void =>
  throwCollectedErrors('Invalid ATTRIBUTE_MODELS configuration', (errors) => {
    for (const [accessorName, config] of Object.entries(models)) {
      const modelName = toModelName(config.model);
      const model = modelOf(prismaMap, modelName);
      if (!model) {
        errors.push(`${accessorName}: Prisma model '${modelName}' does not exist in prismaMap`);
        continue;
      }
      errors.push(
        ...checkAttributeColumns(modelName, config),
        ...checkAttributeIndexes(modelName, config, model.indexes ?? []),
      );
    }
  });
