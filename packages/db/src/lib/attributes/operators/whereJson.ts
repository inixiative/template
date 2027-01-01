/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { column, rawWhere } from '@inixiative/prisma-raw-where';
import { Prisma } from '@template/db/generated/client/client';
import type { AttributeModelName } from '@template/db/lib/attributes/registry';
import { resolveAttributeTarget } from '@template/db/lib/attributes/resolveAttributeTarget';
import type { AttributeOperatorOptions } from '@template/db/lib/attributes/types';
import type { ModelName } from '@template/db/utils/modelNames';
import { isEmptyObject, omitBy } from 'es-toolkit';

const jsonTarget = (
  opName: string,
  model: AttributeModelName | ModelName,
  locator: string,
  options?: AttributeOperatorOptions,
) => {
  const { valueType, locatorFilter } = resolveAttributeTarget(model, locator, options);
  if (valueType !== 'json') {
    throw new Error(
      `${opName}(${model}, '${locator}') requires valueType 'json', got '${valueType}'`,
    );
  }
  return locatorFilter;
};

/** Prisma `where` matching a `json` attribute that contains `part`: an object with these values, whatever
 *  else it holds, or a list with these items. It uses the column's GIN index. Prisma's own
 *  `array_contains` also asks that the column hold a list, so it never finds an object. */
export const attributeWhereJsonContains = (
  model: AttributeModelName | ModelName,
  locator: string,
  part: Prisma.InputJsonValue,
  options?: AttributeOperatorOptions,
): Record<string, unknown> => {
  const locatorFilter = jsonTarget('attributeWhereJsonContains', model, locator, options);
  const contains = Prisma.sql`${column('valueJson')} @> ${JSON.stringify(part)}::jsonb`;
  return { ...locatorFilter, AND: [rawWhere(contains, { name: 'attributeWhereJsonContains' })] };
};

/** What can be asked of the value at a path. */
export type AttributeJsonComparison = Pick<
  Prisma.JsonNullableFilter,
  | 'equals'
  | 'not'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'string_contains'
  | 'string_starts_with'
  | 'string_ends_with'
  | 'array_contains'
  | 'mode'
>;

/** Prisma `where` comparing the value at `path` of a `json` attribute, such as `['quiet', 'startHour']`.
 *  It reads every row of its key: no index serves it. */
export const attributeWhereJsonPath = (
  model: AttributeModelName | ModelName,
  locator: string,
  path: readonly [string, ...string[]],
  comparison: AttributeJsonComparison,
  options?: AttributeOperatorOptions,
): Record<string, unknown> => {
  const locatorFilter = jsonTarget('attributeWhereJsonPath', model, locator, options);
  const compared = omitBy(comparison, (operand) => operand === undefined);
  if (isEmptyObject(compared)) {
    throw new Error(`attributeWhereJsonPath(${model}, '${locator}') requires a comparison`);
  }
  return { ...locatorFilter, valueJson: { path: [...path], ...compared } };
};
