/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { attributeColumnForValueType } from '@template/shared/attributes/parsing/attributeColumnForValueType';
import type { AttributeColumnName } from '@template/shared/attributes/typing/columns';
import {
  ATTRIBUTE_VALUE_TYPES,
  type AttributeValueType,
} from '@template/shared/attributes/typing/valueTypes';

/** The `valueType` held by `column`: the reverse of `attributeColumnForValueType`. */
export const attributeValueTypeForColumn = (column: AttributeColumnName): AttributeValueType =>
  ATTRIBUTE_VALUE_TYPES.find(
    (valueType) => attributeColumnForValueType(valueType) === column,
  ) as AttributeValueType;
