/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { AttributeModelName } from '@template/db/lib/attributes/registry';
import { resolveAttributeTarget } from '@template/db/lib/attributes/resolveAttributeTarget';
import type { AttributeOperatorOptions } from '@template/db/lib/attributes/types';
import type { ModelName } from '@template/db/utils/modelNames';
import {
  type AttributeListItem,
  isAttributeListValueType,
  parseAttributeValue,
} from '@template/shared/attributes';

const listTarget = (
  opName: string,
  model: AttributeModelName | ModelName,
  locator: string,
  values: readonly AttributeListItem[],
  options?: AttributeOperatorOptions,
) => {
  const { valueType, column, locatorFilter } = resolveAttributeTarget(model, locator, options);
  const context = `${opName}(${model}, '${locator}')`;
  if (!isAttributeListValueType(valueType)) {
    throw new Error(`${context} requires a list valueType, got '${valueType}'`);
  }
  const items = parseAttributeValue(valueType, values, context) as AttributeListItem[];
  return { column, locatorFilter, items };
};

/** Prisma `where` matching a list attribute that contains `value`. */
export const attributeWhereListContains = (
  model: AttributeModelName | ModelName,
  locator: string,
  value: AttributeListItem,
  options?: AttributeOperatorOptions,
): Record<string, unknown> => {
  const { locatorFilter, column, items } = listTarget(
    'attributeWhereListContains',
    model,
    locator,
    [value],
    options,
  );
  return { ...locatorFilter, [column]: { array_contains: items } };
};

/** Prisma `where` matching a list attribute that contains every one of `values`. */
export const attributeWhereListContainsAll = (
  model: AttributeModelName | ModelName,
  locator: string,
  values: readonly AttributeListItem[],
  options?: AttributeOperatorOptions,
): Record<string, unknown> => {
  const { locatorFilter, column, items } = listTarget(
    'attributeWhereListContainsAll',
    model,
    locator,
    values,
    options,
  );
  return { ...locatorFilter, [column]: { array_contains: items } };
};

/** Prisma `where` matching a list attribute that contains any of `values`. */
export const attributeWhereListContainsAny = (
  model: AttributeModelName | ModelName,
  locator: string,
  values: readonly AttributeListItem[],
  options?: AttributeOperatorOptions,
): Record<string, unknown> => {
  const { locatorFilter, column, items } = listTarget(
    'attributeWhereListContainsAny',
    model,
    locator,
    values,
    options,
  );
  if (items.length === 0) {
    return { ...locatorFilter, id: { in: [] } };
  }
  return {
    ...locatorFilter,
    OR: items.map((item) => ({ [column]: { array_contains: [item] } })),
  };
};
