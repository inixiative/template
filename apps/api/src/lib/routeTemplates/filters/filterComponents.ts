/**
 * @atlas
 * @kind schema
 * @partOf primitive:routeTemplates
 * @uses primitive:shared
 */

import { z } from '@hono/zod-openapi';
import type { FieldMapEntry } from '@inixiative/json-rules';
import {
  FIELD_REFERENCE_TOKEN_PATTERN,
  isValidFieldReferenceToken,
  JSON_FIELD_OPERATORS,
} from '@template/shared/bracketQuery';
import { keyBy, mapValues } from 'lodash-es';
import {
  type FieldValueType,
  fieldFilterCapability,
  type OperatorFieldFilterCapability,
  type OperatorOperand,
} from '#/lib/prisma/fieldFilterCapability';

// Same-model field reference leaf (`searchFields[a][gt][@]=b`). Advertised on operators
// where `fieldFilterCapability` marks `acceptsFieldReference: true`.
export const fieldReferenceSchema = z
  .object({
    $field: z
      .string()
      .regex(FIELD_REFERENCE_TOKEN_PATTERN)
      .refine(isValidFieldReferenceToken, 'Invalid field reference'),
  })
  .strict()
  .openapi('FieldReference');

const MODE_SCHEMA = z.enum(['default', 'insensitive']);
const NUMERIC_VALUE_SCHEMA = z.union([z.string(), z.number()]);

// JSON operator values: the backend buildJsonWhere accepts non-string scalars
// (null→provider json-null, booleans, numbers) in addition to strings, so the
// schema must not reject those.
const JSON_VALUE = z.union([z.string(), z.boolean(), z.number(), z.null()]);

// Open-ended JSON filter — its own shared $ref. `path` is string|string[] to cover
// both providers (MySQL string, Postgres array); server translates per provider.
export const jsonFilterSchema = z
  .object({
    path: z.union([z.string(), z.array(z.string())]).optional(),
    ...mapValues(keyBy(JSON_FIELD_OPERATORS), () => JSON_VALUE.optional()),
  })
  .strict()
  .openapi('JsonFilter');

const valueSchema = (
  valueType: FieldValueType | 'null',
  enumValues?: readonly string[],
): z.ZodTypeAny => {
  if (valueType === 'null') return z.null();
  if (valueType === 'boolean') return z.boolean();
  if (valueType === 'number') return NUMERIC_VALUE_SCHEMA;
  if (valueType === 'enum') {
    return enumValues?.length ? z.enum(enumValues as [string, ...string[]]) : z.string();
  }
  return z.string();
};

const operandSchema = (operand: OperatorOperand, fieldValue: z.ZodTypeAny): z.ZodTypeAny => {
  const elementSchema = operand.valueKind === 'boolean' ? z.boolean() : fieldValue;
  const body =
    operand.cardinality === 'many'
      ? z.array(operand.acceptsNullElement ? elementSchema.nullable() : elementSchema)
      : elementSchema;
  const withNull = operand.acceptsNull ? body.nullable() : body;
  return operand.acceptsFieldReference ? z.union([withNull, fieldReferenceSchema]) : withNull;
};

const operatorObjectSchema = (capability: OperatorFieldFilterCapability): z.ZodTypeAny => {
  const fieldValue = valueSchema(capability.valueType, capability.enumValues);
  const shape: Record<string, z.ZodTypeAny> = {
    ...mapValues(capability.operators, (operand) => operandSchema(operand, fieldValue).optional()),
    ...(capability.acceptsMode ? { mode: MODE_SCHEMA.optional() } : {}),
  };
  const objectSchema = z.object(shape).strict();
  return capability.acceptsMode
    ? objectSchema.refine(
        (value) => Object.keys(value).some((key) => key !== 'mode'),
        "Filter requires an operator alongside 'mode'",
      )
    : objectSchema;
};

// One lazy cache of named `<Type>[Nullable|List]Filter` $refs. Narrowed enums stay inline
// because their allowed value set varies per route.
const __filterComponents = new Map<string, z.ZodTypeAny>();

const componentNameFor = (entry: FieldMapEntry): string | undefined => {
  if (entry.kind !== 'scalar') return undefined;
  if (entry.isList) return `${entry.type}ListFilter`;
  return entry.isRequired ? `${entry.type}Filter` : `${entry.type}NullableFilter`;
};

const operatorFilterSchema = (
  entry: FieldMapEntry,
  capability: OperatorFieldFilterCapability,
): z.ZodTypeAny => {
  const componentName = componentNameFor(entry);
  if (!componentName) return operatorObjectSchema(capability);
  const cached = __filterComponents.get(componentName);
  if (cached) return cached;
  const schema = operatorObjectSchema(capability).openapi(componentName);
  __filterComponents.set(componentName, schema);
  return schema;
};

// Mechanical Zod emitter over `fieldFilterCapability`: zero domain rules live here.
export const leafFilterSchema = (entry: FieldMapEntry): z.ZodType | undefined => {
  const capability = fieldFilterCapability(entry);
  if (!capability) return undefined;
  const filter =
    capability.kind === 'json' ? jsonFilterSchema : operatorFilterSchema(entry, capability);
  const enumValues = capability.kind === 'json' ? undefined : capability.enumValues;
  const arms = [
    ...capability.bare.valueTypes.map((valueType) => valueSchema(valueType, enumValues)),
    filter,
  ];
  return z.union(arms as [z.ZodTypeAny, z.ZodTypeAny, ...z.ZodTypeAny[]]);
};
