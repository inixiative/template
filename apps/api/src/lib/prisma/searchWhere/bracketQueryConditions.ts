/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { andWhere } from '@inixiative/json-rules';
import { type ModelName, toModelName } from '@template/db';
import { isCombinator } from '@template/shared/bracketQuery';
import { makeError } from '#/lib/errors';
import { combinatorChildren } from '#/lib/prisma/searchWhere/combinatorChildren';
import { fieldConditions } from '#/lib/prisma/searchWhere/fieldConditions';
import { filterableFieldOrThrow } from '#/lib/prisma/searchWhere/filterableFieldOrThrow';
import { relationWhere } from '#/lib/prisma/searchWhere/relationWhere';
import type { BracketQueryContext } from '#/lib/prisma/searchWhere/types';
import type { BracketQueryRecord } from '#/lib/utils/parseBracketNotation';

type Conditions = Record<string, unknown>[];

// The conditions a record of filters contributes; the caller ANDs them.
export const bracketQueryConditions = (
  filters: BracketQueryRecord,
  model: ModelName,
  context: BracketQueryContext,
  prefix = '',
  depth = 0,
): Conditions => {
  if (depth > 10)
    throw makeError({ status: 400, message: 'Search query nesting too deep (max 10 levels)' });

  return Object.entries(filters).flatMap(([key, value]): Conditions => {
    // A combinator names no field, so its children resolve against the same prefix. Only AND
    // flattens into the caller's AND; flattening OR would turn a union into an intersection.
    if (isCombinator(key)) {
      const groups = combinatorChildren(key, value).map((child) =>
        bracketQueryConditions(child, model, context, prefix, depth + 1),
      );
      return key === 'AND' ? groups.flat() : [{ [key]: groups.map(andWhere) }];
    }

    const path = prefix ? `${prefix}.${key}` : key;
    if (key.includes('.')) {
      throw makeError({
        status: 400,
        message: `Invalid search field '${path}': write each step in its own brackets, as in [${key.replaceAll('.', '][')}].`,
      });
    }
    const field = filterableFieldOrThrow(model, prefix, key, context);
    if (field.kind === 'object') {
      const nestedWhere = (nested: BracketQueryRecord) =>
        andWhere(bracketQueryConditions(nested, toModelName(field.type), context, path, depth + 1));
      return [{ [key]: relationWhere(field, value, path, nestedWhere) }];
    }

    const conditions = fieldConditions({ model, name: key, field, path, prefix }, value, context);
    if (!context.orNullFields.includes(path)) return conditions;
    return conditions.map((condition) => ({ OR: [condition, { [key]: null }] }));
  });
};
