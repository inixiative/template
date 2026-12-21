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
  type BareValueCapability,
  type FieldFilterCapability,
  fieldFilterCapability,
  type OperatorOperand,
} from '#/lib/prisma/scalarOperators';

// Same-model field reference leaf (`searchFields[a][gt][@]=b`). Advertised on operators
// where `fieldFilterCapability` marks `fieldReference: true`.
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

const enumValueSchema = (values?: readonly string[]): z.ZodTypeAny =>
  values?.length ? z.enum(values as [string, ...string[]]) : z.string();

const fieldValueSchema = (capability: FieldFilterCapability): z.ZodTypeAny => {
  if (capability.valueType === 'boolean') return z.boolean();
  if (capability.valueType === 'number') return NUMERIC_VALUE_SCHEMA;
  if (capability.valueType === 'enum') return enumValueSchema(capability.enumValues);
  return z.string();
};

const bareValueArms = (
  bare: BareValueCapability,
  capability: FieldFilterCapability,
): z.ZodTypeAny[] =>
  bare.valueTypes.map((kind): z.ZodTypeAny => {
    if (kind === 'null') return z.null();
    if (kind === 'boolean') return z.boolean();
    if (kind === 'number') return NUMERIC_VALUE_SCHEMA;
    if (kind === 'enum') return enumValueSchema(capability.enumValues);
    return z.string();
  });

const operandSchema = (operand: OperatorOperand, fieldValue: z.ZodTypeAny): z.ZodTypeAny => {
  const elem = operand.valueKind === 'boolean' ? z.boolean() : fieldValue;
  const body =
    operand.cardinality === 'many'
      ? z.array(operand.nullableElement ? elem.nullable() : elem)
      : elem;
  const withNull = operand.nullable ? body.nullable() : body;
  return operand.fieldReference ? z.union([withNull, fieldReferenceSchema]) : withNull;
};

const buildOperatorObject = (capability: FieldFilterCapability): z.ZodObject<z.ZodRawShape> => {
  const value = fieldValueSchema(capability);
  const shape: Record<string, z.ZodTypeAny> = {
    ...mapValues(capability.operators, (operand) => operandSchema(operand, value).optional()),
    ...(capability.acceptsMode ? { mode: MODE_SCHEMA.optional() } : {}),
  };
  return z.object(shape).strict();
};

// One lazy cache of named `<ComponentName>Filter` $refs (StringFilter, StringListFilter,
// IntFilter, FloatFilter, DateTimeFilter, BooleanFilter, …). Narrowed enums have no
// componentName and stay inline because their allowed value set varies per route.
const FILTER_COMPONENTS = new Map<string, z.ZodObject<z.ZodRawShape>>();

const operatorFilterSchema = (capability: FieldFilterCapability): z.ZodObject<z.ZodRawShape> => {
  if (capability.kind === 'json') return jsonFilterSchema;
  if (!capability.componentName) return buildOperatorObject(capability);
  const cached = FILTER_COMPONENTS.get(capability.componentName);
  if (cached) return cached;
  const schema = buildOperatorObject(capability).openapi(`${capability.componentName}Filter`);
  FILTER_COMPONENTS.set(capability.componentName, schema);
  return schema;
};

// Mechanical Zod emitter over `fieldFilterCapability`: zero domain rules live here.
export const leafFilterSchema = (entry: FieldMapEntry): z.ZodType | undefined => {
  const capability = fieldFilterCapability(entry);
  if (!capability) return undefined;
  const filter = operatorFilterSchema(capability);
  if (!capability.bare) return filter;
  const arms = [...bareValueArms(capability.bare, capability), filter];
  return z.union(arms as [z.ZodTypeAny, z.ZodTypeAny, ...z.ZodTypeAny[]]);
};
