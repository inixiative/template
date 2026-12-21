/**
 * @atlas
 * @kind schema
 * @partOf primitive:routeTemplates
 * @uses primitive:shared
 */

import { z } from '@hono/zod-openapi';
import type { FieldEntry } from '@inixiative/field-map';
import type { FieldMapEntry } from '@inixiative/json-rules';
import {
  FIELD_REFERENCE_TOKEN_PATTERN,
  isArrayFieldOperator,
  isFieldReferenceOperator,
  isValidFieldReferenceToken,
  JSON_FIELD_OPERATORS,
} from '@template/shared/bracketQuery';
import { keyBy, mapValues } from 'lodash-es';
import { validOperatorsForField } from '#/lib/prisma/scalarOperators';

// Operators that accept a null symbol value (is-null / is-set). On the wire null
// arrives via the `[:]` marker; here the value is simply nullable.
const NULLABLE_OPS = new Set(['equals', 'not']);

// Same-model field reference leaf (`searchFields[a][gt][@]=b`). Advertised on the
// `FIELD_REFERENCE_OPERATORS` arms of scalar and enum filters.
export const fieldReferenceSchema = z
  .object({
    $field: z
      .string()
      .regex(FIELD_REFERENCE_TOKEN_PATTERN)
      .refine(isValidFieldReferenceToken, 'Invalid field reference'),
  })
  .strict()
  .openapi('FieldReference');

const operatorValueSchema = (
  op: string,
  value: z.ZodTypeAny,
  allowFieldReference = true,
): z.ZodTypeAny => {
  if (isArrayFieldOperator(op)) return z.array(value);
  const base = NULLABLE_OPS.has(op) ? value.nullable() : value;
  return allowFieldReference && isFieldReferenceOperator(op)
    ? z.union([base, fieldReferenceSchema])
    : base;
};

// `{ contains?: …, in?: […], … }` for a set of operators over a value schema.
// strict so an unsupported operator is rejected (→ additionalProperties:false in the spec).
const operatorObject = (
  operators: readonly string[],
  value: z.ZodTypeAny,
  allowFieldReference = true,
): z.ZodObject<z.ZodRawShape> =>
  z
    .object(
      mapValues(keyBy(operators), (op) =>
        operatorValueSchema(op, value, allowFieldReference).optional(),
      ),
    )
    .strict();

// JSON operator values: the backend buildJsonWhere accepts non-string scalars
// (null→provider json-null, booleans, numbers) in addition to strings, so the
// schema must not reject those. NULLABLE_OPS (equals/not) carry the null is-null
// symbol; string-prefix ops (string_contains/…) are string-only by nature, but
// the shared value union keeps the schema permissive in line with the server.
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

// One shared `<Type>Filter` $ref per scalar type, operators sourced from the same
// validOperatorsForField the server validates with (so the schema can never advertise an
// operator the server rejects). Built once for the fixed scalar set.
// Only types scalarOperators actually defines operators for. (BigInt/Float/Decimal
// aren't filterable server-side yet — adding them is scalarOperators + coerceValue work.)
const SCALAR_TYPES = ['String', 'Int', 'DateTime', 'Boolean'] as const;
const buildScalarFilters = (allowFieldReference: boolean) =>
  new Map<string, z.ZodObject<z.ZodRawShape>>(
    SCALAR_TYPES.flatMap((type) => {
      const operators = validOperatorsForField({ kind: 'scalar', type } as FieldEntry);
      if (!operators.length) return [];
      const value = type === 'Boolean' ? z.boolean() : z.string();
      const schema = operatorObject(operators, value, allowFieldReference);
      return [[type, allowFieldReference ? schema.openapi(`${type}Filter`) : schema]];
    }),
  );

const SCALAR_FILTERS = buildScalarFilters(true);
const SCALAR_LIST_FILTERS = buildScalarFilters(false);

// Enums are inlined (not a shared $ref): their value set is the lens-narrowed list,
// which varies per route, so a single named component can't represent them.
const enumFilterSchema = (values: readonly string[], allowFieldReference: boolean): z.ZodType => {
  const value = values.length ? z.enum(values as [string, ...string[]]) : z.string();
  return operatorObject(
    validOperatorsForField({ kind: 'enum', type: 'Enum' } as FieldEntry),
    value,
    allowFieldReference,
  );
};

// A bare value (no operator) defaults to the field's operator at runtime
// (wrapBareValue). Wire primitives are string, or null/boolean via the `[:]`
// symbol marker. Json is excluded — it always requires an explicit operator.
const BARE_VALUE = z.union([z.string(), z.boolean(), z.null()]);

// The filter schema for a single leaf field, or undefined when the field isn't
// filterable (e.g. a type the server allows no operators on). Scalars/enums accept
// either a bare value (`field=foo`) or the operator object (`field[contains]=foo`).
export const leafFilterSchema = (entry: FieldMapEntry): z.ZodType | undefined => {
  if (entry.kind === 'enum') {
    const values = entry.values ?? [];
    const bare = values.length ? z.enum(values as [string, ...string[]]) : z.string();
    return z.union([bare, enumFilterSchema(values, !entry.isList)]);
  }
  if (entry.kind !== 'scalar') return undefined;
  if (entry.type === 'Json') return jsonFilterSchema;
  const filter = (entry.isList ? SCALAR_LIST_FILTERS : SCALAR_FILTERS).get(entry.type);
  return filter ? z.union([BARE_VALUE, filter]) : undefined;
};
