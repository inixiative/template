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
import { combinatorGroupsInOrder } from '#/lib/prisma/searchWhere/combinatorGroupsInOrder';
import { fieldQueryToWheres } from '#/lib/prisma/searchWhere/fieldQueryToWheres';
import { relationQueryToPrismaFilter } from '#/lib/prisma/searchWhere/relationQueryToPrismaFilter';
import { searchableFieldOrThrow } from '#/lib/prisma/searchWhere/searchableFieldOrThrow';
import type { BracketQueryContext } from '#/lib/prisma/searchWhere/types';
import type { BracketQueryRecord } from '#/lib/utils/parseBracketNotation';

type Wheres = Record<string, unknown>[];

// The caller ANDs the wheres.
export const bracketQueryToWheres = (
  bracketQuery: BracketQueryRecord,
  model: ModelName,
  context: BracketQueryContext,
  relationPath = '',
  depth = 0,
): Wheres => {
  if (depth > 10)
    throw makeError({ status: 400, message: 'Search query nesting too deep (max 10 levels)' });

  return Object.entries(bracketQuery).flatMap(([key, value]): Wheres => {
    // A combinator names no field, so its groups resolve against the same relation path. Only AND
    // flattens into the caller's AND; flattening OR would turn a union into an intersection.
    if (isCombinator(key)) {
      const wheresByGroup = combinatorGroupsInOrder(key, value).map((group) =>
        bracketQueryToWheres(group, model, context, relationPath, depth + 1),
      );
      return key === 'AND' ? wheresByGroup.flat() : [{ [key]: wheresByGroup.map(andWhere) }];
    }

    const path = relationPath ? `${relationPath}.${key}` : key;
    if (key.includes('.')) {
      throw makeError({
        status: 400,
        message: `Invalid search field '${path}': write each step in its own brackets, as in [${key.replaceAll('.', '][')}].`,
      });
    }
    const field = searchableFieldOrThrow(model, relationPath, key, context);
    if (field.kind === 'object') {
      const nestedWhere = (nestedQuery: BracketQueryRecord) =>
        andWhere(
          bracketQueryToWheres(nestedQuery, toModelName(field.type), context, path, depth + 1),
        );
      return [{ [key]: relationQueryToPrismaFilter(field, value, path, nestedWhere) }];
    }

    const wheres = fieldQueryToWheres(
      { model, name: key, field, path, relationPath },
      value,
      context,
    );
    if (!context.orNullFields.includes(path)) return wheres;
    return wheres.map((where) => ({ OR: [where, { [key]: null }] }));
  });
};
