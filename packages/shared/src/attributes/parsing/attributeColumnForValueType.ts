/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { isAttributeList } from '@template/shared/attributes/parsing/isAttributeList';
import type { AttributeColumnName } from '@template/shared/attributes/typing/columns';
import {
  ATTRIBUTE_LIST_VALUE_TYPES,
  type AttributeValueType,
} from '@template/shared/attributes/typing/valueTypes';

const COLUMN_BY_VALUE_TYPE = {
  boolean: 'valueBoolean',
  text: 'valueText',
  number: 'valueNumber',
  date: 'valueDate',
  json: 'valueJson',
  'text[]': 'valueJsonArray',
  'number[]': 'valueJsonArray',
  'boolean[]': 'valueJsonArray',
} as const satisfies Record<AttributeValueType, AttributeColumnName>;

const VALUE_TYPE_BY_COLUMN = {
  valueBoolean: 'boolean',
  valueText: 'text',
  valueNumber: 'number',
  valueDate: 'date',
  valueJson: 'json',
} as const satisfies Record<Exclude<AttributeColumnName, 'valueJsonArray'>, AttributeValueType>;

/** The physical typed column holding values of `valueType`. */
export const attributeColumnForValueType = (valueType: AttributeValueType): AttributeColumnName =>
  COLUMN_BY_VALUE_TYPE[valueType];

/** The `valueType` of a value read from a typed column with no definition to say: a list's is told
 *  by its items, and one that mixes them reads as `text[]`, which refuses it. */
export const attributeValueTypeForColumn = (
  column: AttributeColumnName,
  value: unknown,
): AttributeValueType =>
  column === 'valueJsonArray'
    ? (ATTRIBUTE_LIST_VALUE_TYPES.find((valueType) => isAttributeList(valueType, value)) ??
      'text[]')
    : VALUE_TYPE_BY_COLUMN[column];
