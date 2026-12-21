/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import type { FieldEntry } from '@inixiative/field-map';
import { fieldAtPath } from '@inixiative/field-map';
import { getLensRoot, type LensNarrowing, projectLens } from '@inixiative/json-rules';
import { type ModelName, toModelName } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { dialect, searchablePaths } from '@template/db/lens';
import { omitSensitiveFieldsFromLens } from '@template/db/lens/omitSensitiveFieldsFromLens';
import {
  FIELD_REFERENCE_OPERATORS,
  hasBracketFieldReference,
  isBracketFieldReference,
  isBracketSymbol,
  isCombinator,
  isFieldOperator,
  isRelationOperator,
  stripRelationOperators,
} from '@template/shared/bracketQuery';
import { castArray, mapValues } from 'lodash-es';
import { makeError } from '#/lib/errors';
import { buildSearchPath } from '#/lib/prisma/buildSearchPath';
import { coerceBooleanValue, coerceValueForField } from '#/lib/prisma/coerceValue';
import { escapeLikePattern } from '#/lib/prisma/escapeLikePattern';
import {
  type FieldReferenceContext,
  validateAndTransformFieldReference,
} from '#/lib/prisma/fieldReference';
import { fieldSearchOperator } from '#/lib/prisma/fieldSearchOperator';
import { buildJsonWhere } from '#/lib/prisma/jsonFilter';
import { isValidPathNotation } from '#/lib/prisma/pathNotation';
import { type FieldFilterCapability, fieldFilterCapability } from '#/lib/prisma/scalarOperators';
import {
  type BracketQueryPrimitive,
  type BracketQueryRecord,
  type BracketQueryValue,
  isBracketQueryRecord,
} from '#/lib/utils/parseBracketNotation';

type BuildWhereOptions = {
  filterLens: LensNarrowing;
  search?: string;
  searchFields?: BracketQueryRecord;
  searchPaths?: string[];
  // Superadmin: skips the picks whitelist (coercion + op validation still apply).
  skipFieldValidation?: boolean;
  filters?: Record<string, unknown>;
  orNullFields?: string[];
};

const isPrimitive = (v: BracketQueryValue): v is BracketQueryPrimitive =>
  typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v === null;

// Prisma rejects a NULL member inside `in` (a typed `Int | Null` array is invalid). When the bracket
// query carries one (`[in][:]=null`), pull the NULL out so it can be OR'd back as `{ field: null }` —
// the only way to match concrete values PLUS NULL in one filter.
const splitNullFromInClause = (
  value: BracketQueryValue | undefined,
): { clause: BracketQueryValue | undefined; orNull: boolean } => {
  if (!isBracketQueryRecord(value)) return { clause: value, orNull: false };
  const record = value as BracketQueryRecord;
  if (!Array.isArray(record.in) || !record.in.includes(null)) {
    return { clause: value, orNull: false };
  }
  return { clause: { ...record, in: record.in.filter((v) => v !== null) }, orNull: true };
};

const MAX_COMBINATOR_CHILDREN = 25;

// `{ '0': …, '1': … }` → ordered array. The wire carries combinator siblings under numeric
// segments and the parse yields numeric-STRING keys, never a real array, so order comes from
// the key rather than insertion.
const indexedChildren = (
  combinator: string,
  value: BracketQueryValue | undefined,
): BracketQueryRecord[] => {
  const entries = isBracketQueryRecord(value) ? Object.entries(value) : [];
  if (
    !entries.length ||
    entries.some(([key, child]) => !/^\d+$/.test(key) || !isBracketQueryRecord(child))
  ) {
    throw makeError({
      status: 400,
      message: `'${combinator}' requires indexed children, e.g. ${combinator}[0][field]`,
    });
  }
  // Every group is its own relation subquery, so an unbounded list buys unbounded database
  // work off one URL. Bounded for the same reason the nesting depth is.
  if (entries.length > MAX_COMBINATOR_CHILDREN) {
    throw makeError({
      status: 400,
      message: `'${combinator}' accepts at most ${MAX_COMBINATOR_CHILDREN} groups, got ${entries.length}`,
    });
  }
  return entries
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([, child]) => child as BracketQueryRecord);
};

const kindLabel = (field: FieldEntry): string => (field.kind === 'enum' ? 'enum' : field.type);

const PATTERN_OPS = new Set(['contains', 'startsWith', 'endsWith']);
const EQUALITY_OPS = new Set(['equals', 'not']);

const isTextField = (field: FieldEntry): boolean =>
  field.kind === 'scalar' && field.type === 'String' && !field.isList;

const matchesLiterally = (
  field: FieldEntry,
  op: string,
  value: unknown,
  insensitive: boolean,
): unknown =>
  typeof value === 'string' &&
  isTextField(field) &&
  (PATTERN_OPS.has(op) || (insensitive && EQUALITY_OPS.has(op)))
    ? escapeLikePattern(value)
    : value;

const wrapBareValue = (
  field: FieldEntry,
  value: BracketQueryPrimitive,
  fieldPath: string,
): Record<string, unknown> => {
  const capability = fieldFilterCapability(field);
  if (!capability?.bare) {
    throw makeError({
      status: 400,
      message: `Field '${fieldPath}' (${kindLabel(field)}) does not support bare values.`,
    });
  }
  // Bare symbols (null/true/false) on a json column → equals that json scalar (null
  // is the provider json-null). Non-symbol bare values never reach here for json.
  if (capability.kind === 'json' && isBracketSymbol(value)) {
    return { equals: value === null ? dialect.jsonNull : value };
  }
  if (value === null) {
    return { equals: null };
  }
  const op = capability.bare.operator;
  return { [op]: matchesLiterally(field, op, coerceValueForField(field, value), false) };
};

const transformOperatorValue = (
  field: FieldEntry,
  value: BracketQueryRecord,
  fieldPath: string,
  fieldReferenceContext: FieldReferenceContext,
): Record<string, unknown> => {
  const capability = fieldFilterCapability(field);
  const validOps = capability ? Object.keys(capability.operators) : [];

  const coerced = mapValues(value, (opValue, op) => {
    if (
      op === 'mode' &&
      capability?.acceptsMode &&
      (opValue === 'default' || opValue === 'insensitive')
    ) {
      return opValue;
    }
    const opCap =
      capability && Object.hasOwn(capability.operators, op) ? capability.operators[op] : undefined;
    if (!opCap) {
      throw makeError({
        status: 400,
        message: `Operator '${op}' is not valid for field '${fieldPath}' (${kindLabel(field)}). Valid: ${validOps.join(', ')}.`,
      });
    }
    if (isBracketFieldReference(opValue)) {
      // Prisma applies `mode: 'insensitive'` to the whole StringFilter (including FieldRef equality,
      // compiling it to ILIKE where the referenced field's `%`/`_` act as wildcards), so refuse `mode`
      // beside `[@]`.
      if (value.mode !== undefined) {
        throw makeError({
          status: 400,
          message: `Field reference on field '${fieldPath}' does not support 'mode'.`,
        });
      }
      return validateAndTransformFieldReference(
        opValue,
        field,
        fieldPath,
        op,
        fieldReferenceContext,
      );
    }
    if (opCap.valueKind === 'boolean') {
      if (opValue === null || opValue === undefined || !isPrimitive(opValue)) {
        throw makeError({
          status: 400,
          message: `Operator '${op}' on field '${fieldPath}' expects a boolean value.`,
        });
      }
      return coerceBooleanValue(opValue);
    }
    if (opCap.cardinality === 'many') {
      if (opValue === null) {
        if (!opCap.nullable) {
          throw makeError({
            status: 400,
            message: `Operator '${op}' on field '${fieldPath}' does not accept null.`,
          });
        }
        return null;
      }
      if (Array.isArray(opValue)) {
        if (opValue.some((item) => !isPrimitive(item))) {
          throw makeError({
            status: 400,
            message: `Operator '${op}' on field '${fieldPath}' expects scalar values.`,
          });
        }
        if (!opCap.nullableElement && opValue.includes(null)) {
          throw makeError({
            status: 400,
            message: `Operator '${op}' on field '${fieldPath}' does not accept null values.`,
          });
        }
        return coerceValueForField(field, opValue);
      }
      if (opValue === undefined || !isPrimitive(opValue)) {
        throw makeError({
          status: 400,
          message: `Operator '${op}' on field '${fieldPath}' expects scalar values.`,
        });
      }
      return [coerceValueForField(field, opValue)];
    }
    if (Array.isArray(opValue) || opValue === undefined || !isPrimitive(opValue)) {
      throw makeError({
        status: 400,
        message: `Operator '${op}' on field '${fieldPath}' expects a scalar value.`,
      });
    }
    if (opValue === null && !opCap.nullable) {
      throw makeError({
        status: 400,
        message: `Operator '${op}' on field '${fieldPath}' does not accept null.`,
      });
    }
    return coerceValueForField(field, opValue);
  });

  const insensitive = coerced.mode === 'insensitive';
  return mapValues(coerced, (opValue, op) => matchesLiterally(field, op, opValue, insensitive));
};

type EnumValuesAt = (path: string) => readonly string[] | undefined;

const enumValuesLookup = (filterLens: LensNarrowing): EnumValuesAt => {
  const rootKey = getLensRoot(filterLens).model;
  const byPath = projectLens(omitSensitiveFieldsFromLens(filterLens));
  return (path) => {
    const segments = path.split('.');
    const fieldName = segments.pop() as string;
    const entry = byPath[[rootKey, ...segments].join('.')]?.fields[fieldName];
    return entry?.kind === 'enum' ? entry.values : undefined;
  };
};

const validateEnumValues = (
  value: BracketQueryValue,
  allowed: readonly string[] | undefined,
  fieldPath: string,
  capability?: FieldFilterCapability,
): void => {
  if (!allowed) return;
  const candidates = isBracketQueryRecord(value)
    ? Object.entries(value)
        .filter(([op]) => !capability || capability.operators[op]?.valueKind === 'field')
        .flatMap(([, v]) => castArray(v))
    : [value];
  for (const candidate of candidates) {
    if (candidate === null || candidate === undefined || isBracketFieldReference(candidate))
      continue;
    if (!allowed.includes(String(candidate))) {
      throw makeError({
        status: 400,
        message: `Value '${String(candidate)}' is not valid for field '${fieldPath}'. Valid: ${allowed.join(', ')}.`,
      });
    }
  }
};

const validateAndTransformSearchFields = (
  obj: BracketQueryRecord,
  searchableFields: readonly string[],
  skipFieldValidation: boolean,
  model: ModelName,
  enumValuesAt: EnumValuesAt,
  prefix = '',
  depth = 0,
): BracketQueryRecord => {
  if (depth > 10)
    throw makeError({ status: 400, message: 'Search query nesting too deep (max 10 levels)' });

  const result: BracketQueryRecord = {};

  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined) continue;

    // Combinators group clauses and name no field, so they do NOT extend the path — children
    // resolve against the same prefix, and the per-leaf whitelist still applies inside each.
    if (isCombinator(key)) {
      result[key] = indexedChildren(key, value).map((child) =>
        validateAndTransformSearchFields(
          child,
          searchableFields,
          skipFieldValidation,
          model,
          enumValuesAt,
          prefix,
          depth + 1,
        ),
      ) as unknown as BracketQueryValue;
      continue;
    }

    const currentPath = prefix ? `${prefix}.${key}` : key;
    if (key.includes('.') || isRelationOperator(key)) {
      throw makeError({ status: 400, message: `Invalid search field: ${currentPath}` });
    }

    // Bare scalar — apply field's default operator + coerce.
    if (isPrimitive(value)) {
      if (!isValidPathNotation(currentPath)) {
        throw makeError({ status: 400, message: `Invalid search field: ${currentPath}` });
      }
      if (!skipFieldValidation && !searchableFields.includes(currentPath)) {
        throw makeError({
          status: 400,
          message: `Field '${currentPath}' is not searchable. Allowed fields: ${searchableFields.join(', ')}`,
        });
      }
      const field = fieldAtPath(prismaMap, model, stripRelationOperators(currentPath));
      if (!field) {
        // Path doesn't resolve in the schema (admin bypass let through an
        // unknown field, or it's a synthetic path). Pass through as-is.
        result[key] = value;
        continue;
      }
      // Json fields take a JsonFilter object (path/string_contains/…). The only bare
      // values allowed are symbols (null/true/false → equals that json scalar).
      if (field.kind === 'scalar' && field.type === 'Json' && !isBracketSymbol(value)) {
        throw makeError({
          status: 400,
          message: `Json field '${currentPath}' requires an operator (path, string_contains, …)`,
        });
      }
      if (field.kind === 'enum') {
        validateEnumValues(value, enumValuesAt(stripRelationOperators(currentPath)), currentPath);
      }
      result[key] = wrapBareValue(field, value, currentPath) as unknown as BracketQueryValue;
      continue;
    }

    if (isBracketFieldReference(value)) {
      throw makeError({
        status: 400,
        message: `Field reference on field '${currentPath}' requires an explicit operator (${FIELD_REFERENCE_OPERATORS.join(', ')}).`,
      });
    }

    if (Array.isArray(value)) {
      throw makeError({
        status: 400,
        message: `Field '${currentPath}' does not support array values without an operator`,
      });
    }
    if (!isBracketQueryRecord(value)) continue;

    const keys = Object.keys(value);
    if (keys.length === 0) {
      throw makeError({
        status: 400,
        message: `Filter on '${currentPath}' cannot be empty.`,
      });
    }

    // Json fields use their own operator set (path/string_contains/…), translated
    // to a Prisma JSON where rather than the scalar operator pipeline.
    const schemaPath = stripRelationOperators(currentPath);
    const field = fieldAtPath(prismaMap, model, schemaPath);
    if (field?.kind === 'scalar' && field.type === 'Json') {
      if (!skipFieldValidation && !searchableFields.includes(currentPath)) {
        throw makeError({
          status: 400,
          message: `Field '${currentPath}' is not searchable. Allowed fields: ${searchableFields.join(', ')}`,
        });
      }
      result[key] = buildJsonWhere(value, currentPath) as unknown as BracketQueryValue;
      continue;
    }

    const hasRelationOp = keys.some(isRelationOperator);
    const hasFieldOp = keys.some(isFieldOperator);

    if (hasRelationOp) {
      if (
        !skipFieldValidation &&
        !searchableFields.some((f) => f === currentPath || f.startsWith(`${currentPath}.`))
      ) {
        throw makeError({
          status: 400,
          message: `Relation '${currentPath}' is not searchable. Allowed fields: ${searchableFields.join(', ')}`,
        });
      }
      const transformedRelation: BracketQueryRecord = {};
      for (const [opKey, opValue] of Object.entries(value)) {
        if (opValue === undefined) continue;
        if (!isRelationOperator(opKey)) {
          throw makeError({
            status: 400,
            message: `Unknown relation operator '${opKey}' on '${currentPath}'.`,
          });
        }
        if (!isBracketQueryRecord(opValue)) {
          throw makeError({
            status: 400,
            message: `Relation operator '${opKey}' on '${currentPath}' requires nested field filters.`,
          });
        }
        transformedRelation[opKey] = validateAndTransformSearchFields(
          opValue,
          searchableFields,
          skipFieldValidation,
          model,
          enumValuesAt,
          currentPath,
          depth + 1,
        ) as BracketQueryValue;
      }
      result[key] = transformedRelation;
      continue;
    }

    if (hasFieldOp) {
      if (!isValidPathNotation(currentPath)) {
        throw makeError({ status: 400, message: `Invalid search field: ${currentPath}` });
      }
      if (!skipFieldValidation && !searchableFields.includes(currentPath)) {
        throw makeError({
          status: 400,
          message: `Field '${currentPath}' is not searchable. Allowed fields: ${searchableFields.join(', ')}`,
        });
      }
      if (!field) {
        if (hasBracketFieldReference(value)) {
          throw makeError({
            status: 400,
            message: `Field reference is not valid for unknown field '${currentPath}'.`,
          });
        }
        // Unknown path under skip-bypass — pass through unchanged.
        result[key] = value;
        continue;
      }
      const operatorValue = transformOperatorValue(field, value, currentPath, {
        rootModel: model,
        prefix,
        searchableFields,
        skipFieldValidation,
      }) as BracketQueryRecord;
      if (field.kind === 'enum') {
        validateEnumValues(
          value,
          enumValuesAt(schemaPath),
          currentPath,
          fieldFilterCapability(field),
        );
      }
      result[key] = operatorValue;
      continue;
    }

    result[key] = validateAndTransformSearchFields(
      value,
      searchableFields,
      skipFieldValidation,
      model,
      enumValuesAt,
      currentPath,
      depth + 1,
    ) as BracketQueryValue;
  }

  return result;
};

// A group's own conditions AND together. One condition needs no wrapper. An empty group cannot
// reach here: `indexedChildren` requires every child to be a record, and every key of a record
// yields a condition.
const allOf = (conditions: Record<string, unknown>[]): Record<string, unknown> =>
  conditions.length === 1 ? (conditions[0] as Record<string, unknown>) : { AND: conditions };

// One transformed record → the conditions it contributes, which the caller ANDs together.
// Combinator children recurse through here rather than being pushed raw, so a grouped leaf gets
// the same null-in-`in` split and orNull treatment a top-level leaf gets.
//
// AND is the ONLY combinator associative with the caller's AND, so it alone flattens into the
// caller's list. Every other combinator contributes exactly one condition, whose arms are each
// group's own conditions AND'd together — flattening OR would turn a union into an
// intersection, silently. The check names AND rather than OR so that a combinator added later
// lands on the correct side by default.
const toConditions = (
  record: BracketQueryRecord,
  orNullFields: string[],
): Record<string, unknown>[] => {
  const out: Record<string, unknown>[] = [];

  for (const [key, value] of Object.entries(record)) {
    if (isCombinator(key) && Array.isArray(value)) {
      const children = value as unknown as BracketQueryRecord[];
      if (key === 'AND') {
        for (const child of children) out.push(...toConditions(child, orNullFields));
      } else {
        out.push({ [key]: children.map((child) => allOf(toConditions(child, orNullFields))) });
      }
      continue;
    }
    const { clause, orNull } = splitNullFromInClause(value);
    if (orNull || orNullFields.includes(key)) {
      out.push({ OR: [{ [key]: clause }, { [key]: null }] });
    } else {
      out.push({ [key]: clause });
    }
  }

  return out;
};

export const buildWhereClause = (options: BuildWhereOptions): Record<string, unknown> => {
  const {
    filterLens,
    search,
    searchFields,
    searchPaths,
    skipFieldValidation = false,
    filters = {},
    orNullFields = [],
  } = options;
  const lens = getLensRoot(filterLens);
  const model = toModelName(lens.model);
  const searchableFields = searchablePaths(filterLens);
  const conditions: Record<string, unknown>[] = [];

  for (const path of searchPaths ?? []) {
    if (!searchableFields.includes(path)) {
      throw makeError({
        status: 500,
        message: `buildWhereClause: searchPaths entry '${path}' is not a searchable path of the ${model} lens.`,
      });
    }
  }
  const globalSearchFields = searchPaths ?? searchableFields;

  if (search?.trim() && globalSearchFields.length) {
    // Split on whitespace so "Phil Smith" matches a row where one field contains "Phil" and another
    // contains "Smith" — the whole string is rarely in one column. Each token ORs across the fields;
    // tokens AND together.
    for (const token of search.trim().split(/\s+/)) {
      const searchConditions = globalSearchFields.flatMap((field) => {
        const def = fieldAtPath(prismaMap, model, stripRelationOperators(field));
        const clause = def && fieldSearchOperator(def, token);
        if (!clause) return [];
        if (!isValidPathNotation(field))
          throw makeError({ status: 400, message: `Invalid searchable field: ${field}` });
        return [buildSearchPath(model, field, clause)];
      });
      if (searchConditions.length) conditions.push({ OR: searchConditions });
    }
  }

  if (searchFields && (searchableFields.length || skipFieldValidation)) {
    const transformed = validateAndTransformSearchFields(
      searchFields,
      searchableFields,
      skipFieldValidation,
      model,
      enumValuesLookup(filterLens),
    );
    conditions.push(...toConditions(transformed, orNullFields));
  }

  return {
    ...filters,
    ...(conditions.length > 0 ? { AND: conditions } : {}),
  };
};
