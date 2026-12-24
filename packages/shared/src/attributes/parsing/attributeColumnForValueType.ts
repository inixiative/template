/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import type { AttributeColumnName } from '@template/shared/attributes/typing/columns';
import type { AttributeValueType } from '@template/shared/attributes/typing/valueTypes';
import { invert } from 'es-toolkit';

const COLUMN_BY_VALUE_TYPE = {
  boolean: 'valueBoolean',
  text: 'valueText',
  number: 'valueNumber',
  date: 'valueDate',
  json: 'valueJson',
  multiSelect: 'valueJsonArray',
} as const satisfies Record<AttributeValueType, AttributeColumnName>;

const VALUE_TYPE_BY_COLUMN: Record<AttributeColumnName, AttributeValueType> =
  invert(COLUMN_BY_VALUE_TYPE);

/** The physical typed column holding values of `valueType`. */
export const attributeColumnForValueType = (valueType: AttributeValueType): AttributeColumnName =>
  COLUMN_BY_VALUE_TYPE[valueType];

/** The `valueType` a typed column holds. */
export const attributeValueTypeForColumn = (column: AttributeColumnName): AttributeValueType =>
  VALUE_TYPE_BY_COLUMN[column];
