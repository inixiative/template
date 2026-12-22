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
  isBracketFieldReference,
  isValidFieldReferenceToken,
  MAX_TRIGRAM_PREDICATES,
  MAX_TRIGRAM_TERM_LENGTH,
} from '@template/shared/bracketQuery';
import { mapValues, pickBy, some } from 'lodash-es';
import {
  type FieldValueType,
  fieldFilterCapability,
  JSON_FILTER_OPERATORS,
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

// JSON equality operator values (`equals` / `not`): buildJsonWhere accepts scalar JSON values
// (null → provider json-null, booleans, numbers, strings); string_* operators take strings only.
const JSON_VALUE = z.union([z.string(), z.boolean(), z.number(), z.null()]);

// Open-ended JSON filter — its own shared $ref, driven by JSON_FILTER_OPERATORS. `path` is
// string|string[] to cover both providers (MySQL string, Postgres array); server translates per
// provider and requires at least one value operator alongside `path`.
export const jsonFilterSchema = z
  .object({
    path: z.union([z.string(), z.array(z.string())]).optional(),
    ...mapValues(JSON_FILTER_OPERATORS, (valueKind) =>
      (valueKind === 'string' ? z.string() : JSON_VALUE).optional(),
    ),
  })
  .strict()
  .refine(
    (value) => some(value, (val, key) => key !== 'path' && val !== undefined),
    "Json filter requires an operator alongside 'path'",
  )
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

const TRIGRAM_TERM_SCHEMA = z
  .string()
  .trim()
  .min(1)
  .max(MAX_TRIGRAM_TERM_LENGTH)
  .describe(`A request may hold ${MAX_TRIGRAM_PREDICATES} trigram filter, across every field.`);

const operandSchema = (operand: OperatorOperand, fieldValue: z.ZodTypeAny): z.ZodTypeAny => {
  if (operand.valueKind === 'trigramTerm') return TRIGRAM_TERM_SCHEMA;
  const elementSchema = operand.valueKind === 'boolean' ? z.boolean() : fieldValue;
  const body =
    operand.cardinality === 'many'
      ? z.array(operand.acceptsNullElement ? elementSchema.nullable() : elementSchema)
      : elementSchema;
  const withNull = operand.acceptsNull ? body.nullable() : body;
  return operand.acceptsFieldReference ? z.union([withNull, fieldReferenceSchema]) : withNull;
};

const trigramOperatorNames = (capability: OperatorFieldFilterCapability): string[] =>
  Object.keys(pickBy(capability.operators, ({ valueKind }) => valueKind === 'trigramTerm'));

const operatorObjectSchema = (capability: OperatorFieldFilterCapability): z.ZodTypeAny => {
  const fieldValue = valueSchema(capability.valueType, capability.enumValues);
  const shape: Record<string, z.ZodTypeAny> = {
    ...mapValues(capability.operators, (operand) => operandSchema(operand, fieldValue).optional()),
    ...(capability.acceptsMode ? { mode: MODE_SCHEMA.optional() } : {}),
  };
  const trigramNames = trigramOperatorNames(capability);
  const objectSchema = z
    .object(shape)
    .strict()
    .refine(
      (value) => some(value, (val, key) => key !== 'mode' && val !== undefined),
      'Filter requires at least one operator',
    );
  if (!capability.acceptsMode) return objectSchema;
  const modeCheckedSchema = objectSchema.refine(
    (value) => !(value.mode !== undefined && some(value, isBracketFieldReference)),
    "Field reference does not support 'mode'",
  );
  if (!trigramNames.length) return modeCheckedSchema;
  return modeCheckedSchema
    .refine(
      (value) => value.mode !== 'default' || trigramNames.every((op) => value[op] === undefined),
      'Trigram operators are always case-insensitive',
    )
    .refine(
      (value) =>
        trigramNames.filter((op) => value[op] !== undefined).length <= MAX_TRIGRAM_PREDICATES,
      `A request may hold ${MAX_TRIGRAM_PREDICATES} trigram filter`,
    );
};

// One lazy cache of named `<Type>[Nullable|List]Filter` $refs. Narrowed enums stay inline
// because their allowed value set varies per route.
const __filterComponents = new Map<string, z.ZodTypeAny>();

const componentNameFor = (
  entry: FieldMapEntry,
  capability: OperatorFieldFilterCapability,
): string | undefined => {
  if (entry.kind !== 'scalar') return undefined;
  if (entry.isList) return `${entry.type}ListFilter`;
  const trigram = trigramOperatorNames(capability).length ? 'Trigram' : '';
  return `${trigram}${entry.type}${entry.isRequired ? '' : 'Nullable'}Filter`;
};

const operatorFilterSchema = (
  entry: FieldMapEntry,
  capability: OperatorFieldFilterCapability,
): z.ZodTypeAny => {
  const componentName = componentNameFor(entry, capability);
  if (!componentName) return operatorObjectSchema(capability);
  const cached = __filterComponents.get(componentName);
  if (cached) return cached;
  const schema = operatorObjectSchema(capability).openapi(componentName);
  __filterComponents.set(componentName, schema);
  return schema;
};

// Mechanical Zod emitter over `fieldFilterCapability`: zero domain rules live here.
export const leafFilterSchema = (
  entry: FieldMapEntry,
  options: { trigramIndexed: boolean },
): z.ZodType | undefined => {
  const capability = fieldFilterCapability(entry, options);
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
