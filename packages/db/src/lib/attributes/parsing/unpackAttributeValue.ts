/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { toProtocolColumns } from '@template/db/lib/attributes/parsing/toProtocolColumns';
import {
  type AttributeValueType,
  attributeValueTypeForColumn,
  decodeAttributeColumnValue,
  populatedAttributeColumns,
} from '@template/shared/attributes';

/**
 * Unpacks the populated value from an attribute row. If `valueType` is omitted, infers the
 * active column from whichever typed column is non-null.
 */
export const unpackAttributeValue = (
  row: Record<string, unknown>,
  valueType?: AttributeValueType,
): unknown => {
  const columns = toProtocolColumns(row);
  if (valueType) return decodeAttributeColumnValue(valueType, columns);
  const populated = populatedAttributeColumns(columns);
  if (populated.length === 0) return null;
  const [column] = populated;
  return decodeAttributeColumnValue(attributeValueTypeForColumn(column, columns[column]), columns);
};
