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
  isTrigramFieldOperator,
  JSON_FIELD_OPERATORS,
  MAX_TRIGRAM_TERM_LENGTH,
  type TrigramFieldOperator,
} from '@template/shared/bracketQuery';
import { keyBy, mapValues, upperFirst } from 'lodash-es';
import { validOperatorsForField } from '#/lib/prisma/scalarOperators';

const ARRAY_OPS = new Set(['in', 'notIn']);
// Operators that accept a null symbol value (is-null / is-set). On the wire null
// arrives via the `[:]` marker; here the value is simply nullable.
const NULLABLE_OPS = new Set(['equals', 'not']);

const operatorValueSchema = (op: string, value: z.ZodTypeAny): z.ZodTypeAny => {
  if (isTrigramFieldOperator(op)) return z.string().trim().min(1).max(MAX_TRIGRAM_TERM_LENGTH);
  if (ARRAY_OPS.has(op)) return z.array(value);
  if (NULLABLE_OPS.has(op)) return value.nullable();
  return value;
};

// `{ contains?: …, in?: […], … }` for a set of operators over a value schema.
// strict so an unsupported operator is rejected (→ additionalProperties:false in the spec).
const operatorObject = (
  operators: readonly string[],
  value: z.ZodTypeAny,
): z.ZodObject<z.ZodRawShape> =>
  z.object(mapValues(keyBy(operators), (op) => operatorValueSchema(op, value).optional())).strict();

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
// operator the server rejects). Built once for the fixed scalar set; String variants with
// opt-in trigram searchOperators are cached lazily in the same map.
// Only types scalarOperators actually defines operators for. (BigInt/Float/Decimal
// aren't filterable server-side yet — adding them is scalarOperators + coerceValue work.)
const SCALAR_TYPES = ['String', 'Int', 'DateTime', 'Boolean'] as const;
const SCALAR_FILTERS = new Map<string, z.ZodObject<z.ZodRawShape>>(
  SCALAR_TYPES.flatMap((type) => {
    const operators = validOperatorsForField({ kind: 'scalar', type } as FieldEntry);
    if (!operators.length) return [];
    const value = type === 'Boolean' ? z.boolean() : z.string();
    return [[type, operatorObject(operators, value).openapi(`${type}Filter`)]];
  }),
);

// Enums are inlined (not a shared $ref): their value set is the lens-narrowed list,
// which varies per route, so a single named component can't represent them.
const enumFilterSchema = (values: readonly string[]): z.ZodType => {
  const value = values.length ? z.enum(values as [string, ...string[]]) : z.string();
  return operatorObject(
    validOperatorsForField({ kind: 'enum', type: 'Enum' } as FieldEntry),
    value,
  );
};

// A bare value (no operator) defaults to the field's operator at runtime
// (wrapBareValue). Wire primitives are string, or null/boolean via the `[:]`
// symbol marker. Json is excluded — it always requires an explicit operator.
const BARE_VALUE = z.union([z.string(), z.boolean(), z.null()]);

const stringFilterWithSearchOperators = (
  searchOperators: readonly TrigramFieldOperator[],
): z.ZodObject<z.ZodRawShape> => {
  const sorted = [...new Set(searchOperators)].sort();
  const cacheKey = `String:${sorted.join(',')}`;
  const cached = SCALAR_FILTERS.get(cacheKey);
  if (cached) return cached;
  const baseOperators = validOperatorsForField({ kind: 'scalar', type: 'String' } as FieldEntry);
  const name = `String${sorted.map(upperFirst).join('And')}Filter`;
  const schema = operatorObject([...baseOperators, ...sorted], z.string()).openapi(name);
  SCALAR_FILTERS.set(cacheKey, schema);
  return schema;
};

// The filter schema for a single leaf field, or undefined when the field isn't
// filterable (e.g. a type the server allows no operators on). Scalars/enums accept
// either a bare value (`field=foo`) or the operator object (`field[contains]=foo`).
export const leafFilterSchema = (
  entry: FieldMapEntry,
  searchOperators?: readonly TrigramFieldOperator[],
): z.ZodType | undefined => {
  if (entry.kind === 'enum') {
    const values = entry.values ?? [];
    const bare = values.length ? z.enum(values as [string, ...string[]]) : z.string();
    return z.union([bare, enumFilterSchema(values)]);
  }
  if (entry.kind !== 'scalar') return undefined;
  if (entry.type === 'Json') return jsonFilterSchema;
  const filter =
    entry.type === 'String' && searchOperators?.length
      ? stringFilterWithSearchOperators(searchOperators)
      : SCALAR_FILTERS.get(entry.type);
  return filter ? z.union([BARE_VALUE, filter]) : undefined;
};
