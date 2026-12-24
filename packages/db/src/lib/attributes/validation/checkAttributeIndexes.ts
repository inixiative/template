/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import type { IndexEntry } from '@inixiative/field-map';
import type { AttributeModelConfig } from '@template/db/lib/attributes/types';
import type { ModelName } from '@template/db/utils/modelNames';
import { ATTRIBUTE_COLUMN_NAMES, type AttributeColumnName } from '@template/shared/attributes';

const isGinIndexOn = ({ type, fields }: IndexEntry, columnName: AttributeColumnName): boolean =>
  type === 'Gin' && fields.length === 1 && fields[0] === columnName;

const isBTreeIndexLeadingWith = (
  { type = 'BTree', fields }: IndexEntry,
  columnName: AttributeColumnName,
  locatorField?: string,
): boolean =>
  type === 'BTree' &&
  (fields[0] === columnName ||
    (locatorField !== undefined && fields[0] === locatorField && fields[1] === columnName));

/** One violation per value column without its index: GIN on `valueJsonArray`, a BTree leading with each
 *  other column. `valueJson` is only compared whole, which a GIN index doesn't serve. */
export const checkAttributeIndexes = (
  modelName: ModelName,
  { locatorField }: AttributeModelConfig,
  indexes: readonly IndexEntry[],
): string[] =>
  ATTRIBUTE_COLUMN_NAMES.flatMap((columnName) => {
    if (columnName === 'valueJson') return [];
    if (columnName === 'valueJsonArray') {
      if (indexes.some((index) => isGinIndexOn(index, columnName))) return [];
      return [
        `${modelName}.valueJsonArray: missing GIN index (add @@index([valueJsonArray], type: Gin))`,
      ];
    }
    if (indexes.some((index) => isBTreeIndexLeadingWith(index, columnName, locatorField)))
      return [];
    const suggested = [locatorField, columnName].filter(Boolean).join(', ');
    return [`${modelName}.${columnName}: missing index (add @@index([${suggested}]))`];
  });
