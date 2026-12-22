/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import type { FieldEntry } from '@inixiative/field-map';
import { fieldAtPath, own } from '@inixiative/field-map';
import { getLensRoot, type LensNarrowing, projectLens } from '@inixiative/json-rules';
import {
  hasTrigramIndex,
  isRawWhereLeaf,
  type ModelName,
  toModelName,
  trigramFieldFilter,
} from '@template/db';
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
  isTrigramFieldOperator,
  MAX_TRIGRAM_PREDICATES,
  MAX_TRIGRAM_TERM_LENGTH,
  stripRelationOperators,
  type TrigramFieldOperator,
} from '@template/shared/bracketQuery';
import { castArray, flatMap, isEmpty, map, mapValues, omit, pickBy, size, some } from 'lodash-es';
import { makeError } from '#/lib/errors';
import { buildSearchPath } from '#/lib/prisma/buildSearchPath';
import { coerceBooleanValue, coerceValueForField, fieldTypeLabel } from '#/lib/prisma/coerceValue';
import { escapeLikePattern } from '#/lib/prisma/escapeLikePattern';
import {
  type FieldFilterCapability,
  fieldFilterCapability,
  type OperatorFieldFilterCapability,
} from '#/lib/prisma/fieldFilterCapability';
import {
  type FieldReferenceContext,
  validateAndTransformFieldReference,
} from '#/lib/prisma/fieldReference';
import { fieldSearchOperator } from '#/lib/prisma/fieldSearchOperator';
import { buildJsonWhere } from '#/lib/prisma/jsonFilter';
import { modelAtPrefix } from '#/lib/prisma/modelAtPrefix';
import { isValidPathNotation } from '#/lib/prisma/pathNotation';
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

const isPrimitive = (v: unknown): v is BracketQueryPrimitive =>
  typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v === null;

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

const PATTERN_OPS = new Set(['contains', 'startsWith', 'endsWith']);
const EQUALITY_OPS = new Set(['equals', 'not']);
const TO_MANY_RELATION_OPERATORS: ReadonlySet<string> = new Set(['some', 'every', 'none']);
const TO_ONE_RELATION_OPERATORS: ReadonlySet<string> = new Set(['is', 'isNot']);

const matchesLiterally = (
  field: FieldEntry,
  op: string,
  value: unknown,
  insensitive: boolean,
): unknown =>
  typeof value === 'string' &&
  field.kind === 'scalar' &&
  field.type === 'String' &&
  !field.isList &&
  (PATTERN_OPS.has(op) || (insensitive && EQUALITY_OPS.has(op)))
    ? escapeLikePattern(value)
    : value;

const wrapBareValue = (
  field: FieldEntry,
  capability: FieldFilterCapability | undefined,
  value: BracketQueryPrimitive,
  fieldPath: string,
): Record<string, unknown> => {
  if (!capability) {
    throw makeError({
      status: 400,
      message: `Field '${fieldPath}' (${fieldTypeLabel(field)}) does not support bare values.`,
    });
  }
  if (capability.kind === 'json') {
    if (!isBracketSymbol(value)) {
      throw makeError({
        status: 400,
        message: `Json field '${fieldPath}' requires an operator (path, string_contains, …)`,
      });
    }
    return { equals: value === null ? dialect.jsonNull : value };
  }
  if (value === null) {
    if (!capability.bare.valueTypes.includes('null')) {
      throw makeError({
        status: 400,
        message: `Field '${fieldPath}' (${fieldTypeLabel(field)}) does not accept null.`,
      });
    }
    return { equals: null };
  }
  const op = capability.bare.operator;
  return { [op]: matchesLiterally(field, op, coerceValueForField(field, value), false) };
};

type TrigramFilterContext = {
  model: ModelName;
  fieldName: string;
  trigramFilterCount: { count: number };
};

const trigramTermFilter = (
  operator: TrigramFieldOperator,
  value: BracketQueryPrimitive,
  mode: unknown,
  fieldPath: string,
  { model, fieldName, trigramFilterCount }: TrigramFilterContext,
): Record<string, unknown> => {
  if (mode === 'default') {
    throw makeError({
      status: 400,
      message: `Operator '${operator}' on field '${fieldPath}' is always case-insensitive; mode 'default' is not supported.`,
    });
  }
  const term = typeof value === 'string' ? value.trim() : '';
  if (!term || term.length > MAX_TRIGRAM_TERM_LENGTH) {
    throw makeError({
      status: 400,
      message: `Operator '${operator}' on field '${fieldPath}' takes a string of 1 to ${MAX_TRIGRAM_TERM_LENGTH} characters.`,
    });
  }
  trigramFilterCount.count += 1;
  if (trigramFilterCount.count > MAX_TRIGRAM_PREDICATES) {
    throw makeError({
      status: 400,
      message: `Too many trigram similarity filters: a request may hold ${MAX_TRIGRAM_PREDICATES}.`,
    });
  }
  return trigramFieldFilter(model, fieldName, operator, term);
};

const transformOperatorValue = (
  field: FieldEntry,
  capability: OperatorFieldFilterCapability | undefined,
  value: BracketQueryRecord,
  fieldPath: string,
  fieldReferenceContext: FieldReferenceContext,
  trigramFilterContext: TrigramFilterContext,
): Record<string, unknown> => {
  const validOps = capability ? Object.keys(capability.operators) : [];

  const coerced = mapValues(value, (opValue, op) => {
    if (op === 'mode' && capability?.acceptsMode) {
      if (opValue === 'default' || opValue === 'insensitive') return opValue;
      throw makeError({
        status: 400,
        message: `Invalid 'mode' value '${String(opValue)}' on field '${fieldPath}'. Valid: default, insensitive.`,
      });
    }
    const operand = capability ? own(capability.operators, op) : undefined;
    if (!operand) {
      throw makeError({
        status: 400,
        message: `Operator '${op}' is not valid for field '${fieldPath}' (${fieldTypeLabel(field)}). Valid: ${validOps.join(', ')}.`,
      });
    }
    if (isBracketFieldReference(opValue)) {
      if (!operand.acceptsFieldReference) {
        throw makeError({
          status: 400,
          message: `Operator '${op}' on field '${fieldPath}' (${fieldTypeLabel(field)}) does not support field references.`,
        });
      }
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
    if (operand.valueKind === 'boolean') {
      return coerceBooleanValue(opValue);
    }
    if (operand.cardinality === 'many') {
      if (opValue === null && operand.acceptsNull) return null;
      const items = castArray<unknown>(opValue);
      if (items.some((item) => !isPrimitive(item))) {
        throw makeError({
          status: 400,
          message: `Operator '${op}' on field '${fieldPath}' expects scalar values.`,
        });
      }
      if (!operand.acceptsNullElement && items.includes(null)) {
        throw makeError({
          status: 400,
          message: `Operator '${op}' on field '${fieldPath}' does not accept null values.`,
        });
      }
      return coerceValueForField(field, items);
    }
    if (!isPrimitive(opValue)) {
      throw makeError({
        status: 400,
        message: `Operator '${op}' on field '${fieldPath}' expects a scalar value.`,
      });
    }
    if (opValue === null && !operand.acceptsNull) {
      throw makeError({
        status: 400,
        message: `Operator '${op}' on field '${fieldPath}' does not accept null.`,
      });
    }
    if (isTrigramFieldOperator(op)) {
      return trigramTermFilter(op, opValue, value.mode, fieldPath, trigramFilterContext);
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
  capability?: OperatorFieldFilterCapability,
): void => {
  if (!allowed) return;
  const candidates =
    isBracketQueryRecord(value) && capability
      ? flatMap(
          pickBy(value, (_, op) => own(capability.operators, op)?.valueKind === 'field'),
          castArray,
        )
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
  trigramFilterCount: { count: number },
  prefix = '',
  depth = 0,
): BracketQueryRecord => {
  if (depth > 10)
    throw makeError({ status: 400, message: 'Search query nesting too deep (max 10 levels)' });

  const result: BracketQueryRecord = {};
  const appendAnd = (clauses: Record<string, unknown>[]) => {
    const existing = Array.isArray(result.AND) ? result.AND : [];
    result.AND = [...existing, ...clauses] as unknown as BracketQueryValue;
  };

  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined) continue;

    // Combinators group clauses and name no field, so they do NOT extend the path — children
    // resolve against the same prefix, and the per-leaf whitelist still applies inside each.
    if (isCombinator(key)) {
      const transformedChildren = indexedChildren(key, value).map((child) =>
        validateAndTransformSearchFields(
          child,
          searchableFields,
          skipFieldValidation,
          model,
          enumValuesAt,
          trigramFilterCount,
          prefix,
          depth + 1,
        ),
      );
      if (key === 'AND') {
        appendAnd(transformedChildren);
      } else {
        result[key] = transformedChildren as unknown as BracketQueryValue;
      }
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
      const schemaPath = stripRelationOperators(currentPath);
      const field = fieldAtPath(prismaMap, model, schemaPath);
      if (!field) {
        // Path doesn't resolve in the schema (admin bypass let through an
        // unknown field, or it's a synthetic path). Pass through as-is.
        result[key] = value;
        continue;
      }
      const capability = fieldFilterCapability(field);
      if (field.kind === 'enum') {
        validateEnumValues(value, enumValuesAt(schemaPath), currentPath);
      }
      result[key] = wrapBareValue(
        field,
        capability,
        value,
        currentPath,
      ) as unknown as BracketQueryValue;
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

    // When `field` resolves from `prismaMap`, dispatch strictly on `field.kind` so wire key names
    // never hijack a scalar into relation traversal or a relation into scalar operator parsing.
    // Only fall back to key-name heuristics when `!field` (unknown/synthetic path under bypass).
    const schemaPath = stripRelationOperators(currentPath);
    const field = fieldAtPath(prismaMap, model, schemaPath);
    const nodeModel = field ? modelAtPrefix(model, stripRelationOperators(prefix)) : model;
    const capability = field
      ? fieldFilterCapability(field, { trigramIndexed: hasTrigramIndex(nodeModel, key) })
      : undefined;
    const hasRelationOp = keys.some(isRelationOperator);
    const hasFieldOp = keys.some(isFieldOperator);

    if (capability?.kind === 'json') {
      if (!skipFieldValidation && !searchableFields.includes(currentPath)) {
        throw makeError({
          status: 400,
          message: `Field '${currentPath}' is not searchable. Allowed fields: ${searchableFields.join(', ')}`,
        });
      }
      result[key] = buildJsonWhere(value, currentPath) as unknown as BracketQueryValue;
      continue;
    }

    const isRelationBranch = field ? field.kind === 'object' && hasRelationOp : hasRelationOp;
    if (isRelationBranch) {
      if (
        !skipFieldValidation &&
        !searchableFields.some((f) => f === currentPath || f.startsWith(`${currentPath}.`))
      ) {
        throw makeError({
          status: 400,
          message: `Relation '${currentPath}' is not searchable. Allowed fields: ${searchableFields.join(', ')}`,
        });
      }
      let allowedRelationOps: ReadonlySet<string> | undefined;
      if (field?.kind === 'object') {
        allowedRelationOps = field.isList ? TO_MANY_RELATION_OPERATORS : TO_ONE_RELATION_OPERATORS;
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
        if (allowedRelationOps && !allowedRelationOps.has(opKey)) {
          const cardinalityLabel = field?.isList ? 'to-many' : 'to-one';
          throw makeError({
            status: 400,
            message: `Relation operator '${opKey}' is not valid on ${cardinalityLabel} relation '${currentPath}'. Valid: ${[...allowedRelationOps].join(', ')}.`,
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
          trigramFilterCount,
          currentPath,
          depth + 1,
        ) as BracketQueryValue;
      }
      result[key] = transformedRelation;
      continue;
    }

    const isOperatorLeaf = field ? field.kind !== 'object' : hasFieldOp || keys.includes('mode');
    if (isOperatorLeaf) {
      if (!isValidPathNotation(currentPath)) {
        throw makeError({ status: 400, message: `Invalid search field: ${currentPath}` });
      }
      if (!skipFieldValidation && !searchableFields.includes(currentPath)) {
        throw makeError({
          status: 400,
          message: `Field '${currentPath}' is not searchable. Allowed fields: ${searchableFields.join(', ')}`,
        });
      }
      if (!some(value, (_, k) => k !== 'mode')) {
        throw makeError({
          status: 400,
          message: `Filter on '${currentPath}' requires an operator alongside 'mode'.`,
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
      const transformedOperators = transformOperatorValue(
        field,
        capability,
        value,
        currentPath,
        { rootModel: model, prefix, searchableFields, skipFieldValidation },
        { model: nodeModel, fieldName: key, trigramFilterCount },
      ) as BracketQueryRecord;
      // why: a raw-where leaf fills a field's whole filter object, so it cannot sit beside other operators.
      const rawWhereLeaves = pickBy(transformedOperators, (operand) => isRawWhereLeaf(operand));
      const operatorValue: BracketQueryRecord = omit(
        transformedOperators,
        Object.keys(rawWhereLeaves),
      );
      if (!isEmpty(rawWhereLeaves)) {
        appendAnd(map(rawWhereLeaves, (leaf) => ({ [key]: leaf })));
        if (isEmpty(omit(operatorValue, 'mode'))) continue;
      }
      if (field.kind === 'enum') {
        validateEnumValues(value, enumValuesAt(schemaPath), currentPath, capability);
      }
      // why: Prisma rejects a NULL member inside `in` (`String | Null` array), so pull NULL out
      // into an OR clause for `in` alone and AND any sibling operators separately so NULL rows
      // cannot bypass them.
      if (Array.isArray(operatorValue.in) && operatorValue.in.includes(null)) {
        const modeEntry = operatorValue.mode !== undefined ? { mode: operatorValue.mode } : {};
        const otherOperators = omit(operatorValue, ['in', 'mode']);
        const clauses: Record<string, unknown>[] = [
          {
            OR: [
              { [key]: { in: operatorValue.in.filter((item) => item !== null), ...modeEntry } },
              { [key]: null },
            ],
          },
        ];
        if (!isEmpty(otherOperators)) {
          clauses.push({ [key]: { ...otherOperators, ...modeEntry } });
        }
        appendAnd(clauses);
        continue;
      }
      // why: Prisma 7 list filters (*NullableListFilter) accept at most one operator per object,
      // so split multi-operator list filters into ANDed single-operator clauses on the same node.
      if (field.isList && size(operatorValue) > 1) {
        appendAnd(map(operatorValue, (opVal, op) => ({ [key]: { [op]: opVal } })));
      } else {
        result[key] = operatorValue;
      }
      continue;
    }

    if (field?.kind === 'object' && field.isList) {
      throw makeError({
        status: 400,
        message: `To-many relation '${currentPath}' requires a relation operator (some, every, none).`,
      });
    }

    result[key] = validateAndTransformSearchFields(
      value,
      searchableFields,
      skipFieldValidation,
      model,
      enumValuesAt,
      trigramFilterCount,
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
// the same orNull treatment a top-level leaf gets.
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
    if (orNullFields.includes(key) && value !== null) {
      out.push({ OR: [{ [key]: value }, { [key]: null }] });
    } else {
      out.push({ [key]: value });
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
      { count: 0 },
    );
    conditions.push(...toConditions(transformed, orNullFields));
  }

  return {
    ...filters,
    ...(conditions.length > 0 ? { AND: conditions } : {}),
  };
};
