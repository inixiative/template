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
import { combinatorQueryToBracketQueries } from '#/lib/prisma/searchToPrismaWhere/advancedSearch/combinatorQueryToBracketQueries';
import { fieldQueryToPrismaWheres } from '#/lib/prisma/searchToPrismaWhere/advancedSearch/fieldQueryToPrismaWheres';
import { relationQueryToPrismaWhere } from '#/lib/prisma/searchToPrismaWhere/advancedSearch/relationQueryToPrismaWhere';
import { validateSearchableField } from '#/lib/prisma/searchToPrismaWhere/advancedSearch/validateSearchableField';
import type { BracketQueryContext, PrismaWhere } from '#/lib/prisma/searchToPrismaWhere/types';
import type { BracketQueryRecord } from '#/lib/utils/parseBracketNotation';

// The caller ANDs the wheres.
export const bracketQueryToPrismaWheres = (
  bracketQuery: BracketQueryRecord,
  model: ModelName,
  context: BracketQueryContext,
  relationPath = '',
  depth = 0,
): PrismaWhere[] => {
  if (depth > 10)
    throw makeError({ status: 400, message: 'Search query nesting too deep (max 10 levels)' });

  return Object.entries(bracketQuery).flatMap(([key, query]): PrismaWhere[] => {
    // A combinator names no field, so its groups resolve against the same relation path. Only AND
    // flattens into the caller's AND; flattening OR would turn a union into an intersection.
    if (isCombinator(key)) {
      const wheresByGroup = combinatorQueryToBracketQueries(key, query).map((group) =>
        bracketQueryToPrismaWheres(group, model, context, relationPath, depth + 1),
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
    const field = validateSearchableField(model, relationPath, key, context);
    const queriedField = { model, name: key, field, path, relationPath };
    if (field.kind === 'object') {
      const nestedQueryToPrismaWhere = (nestedQuery: BracketQueryRecord) =>
        andWhere(
          bracketQueryToPrismaWheres(
            nestedQuery,
            toModelName(field.type),
            context,
            path,
            depth + 1,
          ),
        );
      return [relationQueryToPrismaWhere(queriedField, query, nestedQueryToPrismaWhere)];
    }

    const wheres = fieldQueryToPrismaWheres(queriedField, query, context);
    if (!context.orNullFields.includes(path)) return wheres;
    return wheres.map((where) => ({ OR: [where, { [key]: null }] }));
  });
};
