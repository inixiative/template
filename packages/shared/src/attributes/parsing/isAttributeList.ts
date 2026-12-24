/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import type {
  AttributeListItem,
  AttributeListValueType,
} from '@template/shared/attributes/typing/valueTypes';
import { isBoolean, isString } from 'es-toolkit';

const IS_ITEM_OF: Record<AttributeListValueType, (item: unknown) => boolean> = {
  'text[]': isString,
  'number[]': Number.isFinite,
  'boolean[]': isBoolean,
};

/** Whether `value` is a list holding only the items `valueType` names. */
export const isAttributeList = (
  valueType: AttributeListValueType,
  value: unknown,
): value is AttributeListItem[] =>
  Array.isArray(value) && value.every((item) => IS_ITEM_OF[valueType](item));
