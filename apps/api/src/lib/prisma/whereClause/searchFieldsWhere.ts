/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { fieldOf } from '@inixiative/field-map';
import { hasTrigramIndex, type ModelName, toModelName } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import {
  FIELD_REFERENCE_OPERATORS,
  isBracketFieldReference,
  isCombinator,
  isFieldOperator,
  isRelationOperator,
} from '@template/shared/bracketQuery';
import { makeError } from '#/lib/errors';
import { fieldFilterCapability } from '#/lib/prisma/fieldFilterCapability';
import { assertFieldSearchable } from '#/lib/prisma/whereClause/assertFieldSearchable';
import { bareFieldWhere } from '#/lib/prisma/whereClause/bareFieldWhere';
import { combinatorChildren } from '#/lib/prisma/whereClause/combinatorChildren';
import { buildJsonWhere } from '#/lib/prisma/whereClause/jsonFilter';
import { operatorFieldWhere } from '#/lib/prisma/whereClause/operatorFieldWhere';
import { relationWhere } from '#/lib/prisma/whereClause/relationWhere';
import type { SearchFieldsContext } from '#/lib/prisma/whereClause/types';
import {
  type BracketQueryRecord,
  type BracketQueryValue,
  isBracketQueryPrimitive,
  isBracketQueryRecord,
} from '#/lib/utils/parseBracketNotation';

export const searchFieldsWhere = (
  obj: BracketQueryRecord,
  model: ModelName | undefined,
  context: SearchFieldsContext,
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
      const children = combinatorChildren(key, value).map((child) =>
        searchFieldsWhere(child, model, context, prefix, depth + 1),
      );
      if (key === 'AND') appendAnd(children);
      else result[key] = children as unknown as BracketQueryValue;
      continue;
    }

    const path = prefix ? `${prefix}.${key}` : key;
    if (key.includes('.') || isRelationOperator(key)) {
      throw makeError({ status: 400, message: `Invalid search field: ${path}` });
    }
    const field = model && fieldOf(prismaMap, model, key);

    if (isBracketQueryPrimitive(value)) {
      result[key] = bareFieldWhere(field, value, path, context) as BracketQueryValue;
      continue;
    }
    if (isBracketFieldReference(value)) {
      throw makeError({
        status: 400,
        message: `Field reference on field '${path}' requires an explicit operator (${FIELD_REFERENCE_OPERATORS.join(', ')}).`,
      });
    }
    if (Array.isArray(value)) {
      throw makeError({
        status: 400,
        message: `Field '${path}' does not support array values without an operator`,
      });
    }
    if (!isBracketQueryRecord(value)) continue;

    const keys = Object.keys(value);
    if (keys.length === 0) {
      throw makeError({ status: 400, message: `Filter on '${path}' cannot be empty.` });
    }

    // When `field` resolves from `prismaMap`, dispatch strictly on `field.kind` so wire key names
    // never hijack a scalar into relation traversal or a relation into scalar operator parsing.
    // Only fall back to key-name heuristics when `!field` (unknown/synthetic path under bypass).
    const capability =
      model && field
        ? fieldFilterCapability(field, { trigramIndexed: hasTrigramIndex(model, key) })
        : undefined;
    if (capability?.kind === 'json') {
      assertFieldSearchable(path, context);
      result[key] = buildJsonWhere(value, path) as unknown as BracketQueryValue;
      continue;
    }

    const relatedModel = field?.kind === 'object' ? toModelName(field.type) : undefined;
    const nestedWhere = (nested: BracketQueryRecord) =>
      searchFieldsWhere(nested, relatedModel, context, path, depth + 1);

    if ((!field || field.kind === 'object') && keys.some(isRelationOperator)) {
      result[key] = relationWhere(field, value, path, context, nestedWhere);
      continue;
    }

    const isOperatorLeaf = field
      ? field.kind !== 'object'
      : keys.some(isFieldOperator) || keys.includes('mode');
    if (isOperatorLeaf) {
      const { fieldValue, clauses } = operatorFieldWhere(
        { model, name: key, field, capability, value, path, prefix },
        context,
      );
      if (clauses.length) appendAnd(clauses);
      if (fieldValue) result[key] = fieldValue;
      continue;
    }

    if (field?.kind === 'object' && field.isList) {
      throw makeError({
        status: 400,
        message: `To-many relation '${path}' requires a relation operator (some, every, none).`,
      });
    }

    result[key] = nestedWhere(value);
  }

  return result;
};
