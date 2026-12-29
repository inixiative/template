/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { type AccessorName, type ModelName, toModelName } from '@template/db/utils/modelNames';
import { isUndefined, omitBy } from 'es-toolkit';

export const pseudoRecord = (
  model: ModelName | AccessorName,
  fields: Record<string, unknown> = {},
): Record<string, unknown> => {
  toModelName(model);
  return { ...omitBy(fields, isUndefined), id: '' };
};
