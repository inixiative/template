/**
 * @atlas
 * @kind type
 * @partOf primitive:shared
 * @uses none
 */
import { FieldKind } from '@inixiative/json-rules';

export const ATTRIBUTE_LIST_VALUE_TYPES = ['text[]', 'number[]', 'boolean[]'] as const;

export const ATTRIBUTE_VALUE_TYPES = [
  'boolean',
  'text',
  'number',
  'date',
  'json',
  ...ATTRIBUTE_LIST_VALUE_TYPES,
] as const;

export type AttributeListValueType = (typeof ATTRIBUTE_LIST_VALUE_TYPES)[number];

export type AttributeListItem = string | number | boolean;

export const isAttributeListValueType = (
  valueType: AttributeValueType,
): valueType is AttributeListValueType =>
  (ATTRIBUTE_LIST_VALUE_TYPES as readonly string[]).includes(valueType);

export type AttributeValueType = (typeof ATTRIBUTE_VALUE_TYPES)[number];

export const isAttributeValueType = (value: unknown): value is AttributeValueType =>
  typeof value === 'string' && (ATTRIBUTE_VALUE_TYPES as readonly string[]).includes(value);

/** Maps every AttributeValueType to its corresponding `@inixiative/json-rules` FieldKind. */
export const ATTRIBUTE_FIELD_KIND_BY_VALUE_TYPE: Record<AttributeValueType, FieldKind> = {
  boolean: FieldKind.Boolean,
  text: FieldKind.String,
  number: FieldKind.Float,
  date: FieldKind.DateTime,
  json: FieldKind.Json,
  'text[]': FieldKind.Json,
  'number[]': FieldKind.Json,
  'boolean[]': FieldKind.Json,
};

/** What one item of each list type is. */
export const ATTRIBUTE_LIST_ITEM_KIND = {
  'text[]': FieldKind.String,
  'number[]': FieldKind.Float,
  'boolean[]': FieldKind.Boolean,
} as const satisfies Record<AttributeListValueType, FieldKind>;
