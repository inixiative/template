/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import type { FieldEntry } from '@inixiative/field-map';
import { fieldAtPath, fieldOf, relationTarget } from '@inixiative/field-map';
import { getLensRoot, type LensNarrowing, projectLens } from '@inixiative/json-rules';
import { isRawWhereLeaf, type ModelName, toModelName, trigramFieldFilter } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { dialect, searchablePaths } from '@template/db/lens';
import { omitSensitiveFieldsFromLens } from '@template/db/lens/omitSensitiveFieldsFromLens';
import {
  FIELD_OPERATORS,
  isArrayFieldOperator,
  isBracketSymbol,
  isCombinator,
  isRelationOperator,
  isTrigramFieldOperator,
  MAX_TRIGRAM_TERM_LENGTH,
  RELATION_OPERATORS,
  type TrigramFieldOperator,
} from '@template/shared/bracketQuery';
import { isEmpty, mapValues, omit, pickBy } from 'lodash-es';
import { makeError } from '#/lib/errors';
import { buildSearchPath } from '#/lib/prisma/buildSearchPath';
import { coerceValueForField } from '#/lib/prisma/coerceValue';
import { escapeLikePattern } from '#/lib/prisma/escapeLikePattern';
import { fieldSearchOperator } from '#/lib/prisma/fieldSearchOperator';
import { buildJsonWhere } from '#/lib/prisma/jsonFilter';
import { isValidPathNotation } from '#/lib/prisma/pathNotation';
import {
  defaultOperatorForField,
  isTextField,
  validOperatorsForField,
} from '#/lib/prisma/scalarOperators';
import type {
  BracketQueryPrimitive,
  BracketQueryRecord,
  BracketQueryValue,
} from '#/lib/utils/parseBracketNotation';

type BuildWhereOptions = {
  filterLens: LensNarrowing;
  search?: string;
  searchFields?: BracketQueryRecord;
  searchPaths?: string[];
  searchOperators?: readonly TrigramFieldOperator[];
  // Superadmin: skips the picks whitelist (coercion + op validation still apply).
  skipFieldValidation?: boolean;
  filters?: Record<string, unknown>;
  orNullFields?: string[];
};

const MAX_TRIGRAM_PREDICATES = 10;

type ModelField = {
  model: string;
  fieldName: string;
  field: FieldEntry;
};

type TrigramPredicateCounter = {
  count: number;
};

type SearchFieldsContext = {
  searchableFields: readonly string[];
  skipFieldValidation: boolean;
  model: ModelName;
  enumValuesAt: EnumValuesAt;
  searchOperators: readonly TrigramFieldOperator[];
  trigramPredicateCounter: TrigramPredicateCounter;
};

const modelFieldAtPath = (rootModel: string, dottedPath: string): ModelField | undefined => {
  const segments = stripRelationOperators(dottedPath).split('.');
  const fieldName = segments.pop();
  if (!fieldName) return undefined;
  const targetModel =
    segments.length > 0 ? relationTarget(prismaMap, rootModel, segments) : rootModel;
  if (!targetModel) return undefined;
  const field = fieldOf(prismaMap, targetModel, fieldName);
  return field ? { model: targetModel, fieldName, field } : undefined;
};

const validateAndBuildTrigramFieldFilter = (
  target: ModelField,
  operator: TrigramFieldOperator,
  rawValue: unknown,
  fieldPath: string,
  counter: TrigramPredicateCounter,
): Record<string, unknown> => {
  if (typeof rawValue !== 'string' || !rawValue.trim()) {
    throw makeError({
      status: 400,
      message: `Operator '${operator}' on field '${fieldPath}' requires a non-empty string.`,
    });
  }
  const term = rawValue.trim();
  if (term.length > MAX_TRIGRAM_TERM_LENGTH) {
    throw makeError({
      status: 400,
      message: `Operator '${operator}' on field '${fieldPath}' accepts at most ${MAX_TRIGRAM_TERM_LENGTH} characters.`,
    });
  }
  counter.count += 1;
  if (counter.count > MAX_TRIGRAM_PREDICATES) {
    throw makeError({
      status: 400,
      message: `At most ${MAX_TRIGRAM_PREDICATES} trigram similarity predicates are allowed per request.`,
    });
  }
  return trigramFieldFilter(target.model, target.fieldName, operator, term);
};

const isPrimitive = (v: BracketQueryValue): v is BracketQueryPrimitive =>
  typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v === null;

const isRecord = (v: BracketQueryValue | undefined): v is BracketQueryRecord =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

// A field's operators whose `in` list holds a NULL (`[in][:]=null`). Prisma rejects one there.
const isNullableList = (
  value: BracketQueryValue | undefined,
): value is BracketQueryRecord & { in: BracketQueryPrimitive[] } =>
  isRecord(value) && !isRawWhereLeaf(value) && Array.isArray(value.in) && value.in.includes(null);

// One field's conditions, which the caller ANDs together. A NULL in `in` becomes its own OR arm, so it
// widens the list alone: operators beside the list still hold on every row.
const conditionsOfField = (
  key: string,
  value: BracketQueryValue | undefined,
): Record<string, unknown>[] => {
  if (!isNullableList(value)) return [{ [key]: value }];
  const list = value.in.filter((member) => member !== null);
  const besideList = omit(value, 'in');
  const isListAlone = isEmpty(omit(besideList, 'mode'));
  const listed = { [key]: isListAlone ? { ...value, in: list } : { in: list } };
  const listOrNull = { OR: [listed, { [key]: null }] };
  return isListAlone ? [listOrNull] : [{ [key]: besideList }, listOrNull];
};

// `tokens.some.name` → `tokens.name`. `modelFieldAtPath` walks Prisma model
// relations but doesn't know about Prisma's relation operators, so we strip
// them before calling.
const stripRelationOperators = (path: string): string =>
  path
    .split('.')
    .filter((seg) => !isRelationOperator(seg))
    .join('.');

const MAX_COMBINATOR_CHILDREN = 25;

// `{ '0': …, '1': … }` → ordered array. The wire carries combinator siblings under numeric
// segments and the parse yields numeric-STRING keys, never a real array, so order comes from
// the key rather than insertion.
const indexedChildren = (
  combinator: string,
  value: BracketQueryValue | undefined,
): BracketQueryRecord[] => {
  const entries = isRecord(value) ? Object.entries(value) : [];
  if (!entries.length || entries.some(([key, child]) => !/^\d+$/.test(key) || !isRecord(child))) {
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
): Record<string, unknown> => {
  // Bare symbols (null/true/false) on a json column → equals that json scalar (null
  // is the provider json-null). Non-symbol bare values never reach here for json.
  if (field.kind === 'scalar' && field.type === 'Json' && isBracketSymbol(value)) {
    return { equals: value === null ? dialect.jsonNull : value };
  }
  if (value === null) {
    return { equals: null };
  }
  const op = defaultOperatorForField(field);
  return { [op]: matchesLiterally(field, op, coerceValueForField(field, value), false) };
};

const transformOperatorValue = (
  target: ModelField,
  value: BracketQueryRecord,
  fieldPath: string,
  searchOperators: readonly TrigramFieldOperator[],
): Record<string, unknown> => {
  const { field } = target;
  const validOps = validOperatorsForField(field, {
    model: target.model,
    fieldName: target.fieldName,
    searchOperators,
  });
  const coerced = mapValues(value, (opValue, op) => {
    // Non-operator keys (like `mode`) pass through. Anything that looks
    // like an operator must be valid for the field's kind.
    if (!(FIELD_OPERATORS as readonly string[]).includes(op)) return opValue;
    if (!validOps.includes(op)) {
      throw makeError({
        status: 400,
        message: `Operator '${op}' is not valid for field '${fieldPath}' (${kindLabel(field)}). Valid: ${validOps.join(', ')}.`,
      });
    }
    return isArrayFieldOperator(op) && !Array.isArray(opValue)
      ? [coerceValueForField(field, opValue)]
      : coerceValueForField(field, opValue);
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
): void => {
  if (!allowed) return;
  const candidates = isRecord(value) ? Object.values(value).flat() : [value];
  for (const candidate of candidates) {
    if (candidate === null || candidate === undefined) continue;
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
  ctx: SearchFieldsContext,
  prefix = '',
  depth = 0,
): BracketQueryRecord => {
  if (depth > 10)
    throw makeError({ status: 400, message: 'Search query nesting too deep (max 10 levels)' });

  const { searchableFields, skipFieldValidation, model, enumValuesAt, searchOperators } = ctx;
  const result: BracketQueryRecord = {};
  const extraAndConditions: BracketQueryRecord[] = [];

  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined) continue;

    // Combinators group clauses and name no field, so they do NOT extend the path — children
    // resolve against the same prefix, and the per-leaf whitelist still applies inside each.
    if (isCombinator(key)) {
      result[key] = indexedChildren(key, value).map((child) =>
        validateAndTransformSearchFields(child, ctx, prefix, depth + 1),
      ) as unknown as BracketQueryValue;
      continue;
    }

    const currentPath = prefix ? `${prefix}.${key}` : key;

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
      result[key] = wrapBareValue(field, value) as unknown as BracketQueryValue;
      continue;
    }

    if (Array.isArray(value)) {
      throw makeError({
        status: 400,
        message: `Field '${currentPath}' does not support array values without an operator`,
      });
    }
    if (!isRecord(value)) continue;

    // Json fields use their own operator set (path/string_contains/…), translated
    // to a Prisma JSON where rather than the scalar operator pipeline.
    const fieldAtCurrentPath = fieldAtPath(prismaMap, model, stripRelationOperators(currentPath));
    if (fieldAtCurrentPath?.kind === 'scalar' && fieldAtCurrentPath.type === 'Json') {
      if (!skipFieldValidation && !searchableFields.includes(currentPath)) {
        throw makeError({
          status: 400,
          message: `Field '${currentPath}' is not searchable. Allowed fields: ${searchableFields.join(', ')}`,
        });
      }
      result[key] = buildJsonWhere(value, currentPath) as unknown as BracketQueryValue;
      continue;
    }

    const keys = Object.keys(value);
    const hasRelationOp = keys.some(isRelationOperator);
    const hasFieldOp = keys.some((k) => (FIELD_OPERATORS as readonly string[]).includes(k));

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
      if (fieldAtCurrentPath && fieldAtCurrentPath.kind !== 'object') {
        throw makeError({
          status: 400,
          message: `'${currentPath}' is not a relation, so it takes no ${keys.find(isRelationOperator)}.`,
        });
      }
      result[key] = mapValues(value, (opValue, op) => {
        if (!isRelationOperator(op) || !isRecord(opValue)) {
          throw makeError({
            status: 400,
            message: `Relation '${currentPath}' takes conditions under ${RELATION_OPERATORS.join(', ')}; '${op}' is not one.`,
          });
        }
        return splitNullsInRelated(
          validateAndTransformSearchFields(opValue, ctx, currentPath, depth + 1),
        );
      });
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
      const target = modelFieldAtPath(model, currentPath);
      if (!target) {
        if (keys.some(isTrigramFieldOperator)) {
          throw makeError({
            status: 400,
            message: `Trigram operators are not valid for unknown field '${currentPath}'.`,
          });
        }
        // Unknown path under skip-bypass — pass through unchanged.
        result[key] = value;
        continue;
      }
      const { field } = target;
      const trigramOperators = keys.filter(isTrigramFieldOperator);
      if (trigramOperators.length > 0) {
        const regularValue = pickBy(value, (_opValue, op) => !isTrigramFieldOperator(op));
        const regularKeys = Object.keys(regularValue);
        const validOps = validOperatorsForField(field, {
          model: target.model,
          fieldName: target.fieldName,
          searchOperators,
        });
        for (const op of trigramOperators) {
          if (!validOps.includes(op)) {
            throw makeError({
              status: 400,
              message: `Operator '${op}' is not valid for field '${currentPath}' (${kindLabel(field)}). Valid: ${validOps.join(', ')}.`,
            });
          }
        }
        for (const siblingKey of regularKeys) {
          if (siblingKey === 'mode') {
            if (regularValue.mode !== 'insensitive') {
              throw makeError({
                status: 400,
                message: `Operator '${trigramOperators[0]}' on field '${currentPath}' is always case-insensitive; mode '${String(regularValue.mode)}' is not supported.`,
              });
            }
            continue;
          }
          if (!(FIELD_OPERATORS as readonly string[]).includes(siblingKey)) {
            throw makeError({
              status: 400,
              message: `Unknown operator '${siblingKey}' on field '${currentPath}' (${kindLabel(field)}). Valid: ${validOps.join(', ')}.`,
            });
          }
        }
        const hasRegularFieldOperator = regularKeys.some((k) =>
          (FIELD_OPERATORS as readonly string[]).includes(k),
        );
        const trigramFilters = trigramOperators.map((op) =>
          validateAndBuildTrigramFieldFilter(
            target,
            op,
            value[op],
            currentPath,
            ctx.trigramPredicateCounter,
          ),
        );
        if (trigramFilters.length === 1 && !hasRegularFieldOperator) {
          result[key] = trigramFilters[0] as unknown as BracketQueryValue;
        } else {
          for (const filter of trigramFilters) {
            extraAndConditions.push({ [key]: filter as unknown as BracketQueryValue });
          }
          if (hasRegularFieldOperator) {
            const regularClause = transformOperatorValue(
              target,
              regularValue,
              currentPath,
              searchOperators,
            ) as BracketQueryRecord;
            extraAndConditions.push({ [key]: regularClause });
          }
        }
        continue;
      }
      const operatorValue = transformOperatorValue(
        target,
        value,
        currentPath,
        searchOperators,
      ) as BracketQueryRecord;
      if (field.kind === 'enum') {
        validateEnumValues(
          operatorValue,
          enumValuesAt(stripRelationOperators(currentPath)),
          currentPath,
        );
      }
      result[key] = operatorValue;
      continue;
    }

    result[key] = splitNullsInRelated(
      validateAndTransformSearchFields(value, ctx, currentPath, depth + 1),
    );
  }

  if (extraAndConditions.length > 0) {
    const existingAnd = Array.isArray(result.AND)
      ? (result.AND as unknown as BracketQueryRecord[])
      : [];
    result.AND = [...existingAnd, ...extraAndConditions] as unknown as BracketQueryValue;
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
    const conditions = conditionsOfField(key, value);
    const isWidened = orNullFields.includes(key);
    // A nullable list on its own already lets NULL through.
    if (!isWidened || (isNullableList(value) && conditions.length === 1)) out.push(...conditions);
    else out.push({ OR: [allOf(conditions), { [key]: null }] });
  }

  return out;
};

const holdsNullInList = (record: BracketQueryRecord): boolean =>
  Object.entries(record).some(([key, value]) =>
    isCombinator(key) && Array.isArray(value)
      ? (value as unknown as BracketQueryRecord[]).some(holdsNullInList)
      : isNullableList(value),
  );

// `toConditions` stops at a relation, whose conditions have to stay on one related row. So a NULL in
// a list below one is split there, in place.
const splitNullsInRelated = (record: BracketQueryRecord): BracketQueryRecord =>
  holdsNullInList(record) ? (allOf(toConditions(record, [])) as BracketQueryRecord) : record;

export const buildWhereClause = (options: BuildWhereOptions): Record<string, unknown> => {
  const {
    filterLens,
    search,
    searchFields,
    searchPaths,
    searchOperators = [],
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
    const transformed = validateAndTransformSearchFields(searchFields, {
      searchableFields,
      skipFieldValidation,
      model,
      enumValuesAt: enumValuesLookup(filterLens),
      searchOperators,
      trigramPredicateCounter: { count: 0 },
    });
    conditions.push(...toConditions(transformed, orNullFields));
  }

  return {
    ...filters,
    ...(conditions.length > 0 ? { AND: conditions } : {}),
  };
};
