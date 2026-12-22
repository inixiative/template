/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { fieldAtPath } from '@inixiative/field-map';
import type { ModelName } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { stripRelationOperators } from '@template/shared/bracketQuery';
import { makeError } from '#/lib/errors';
import { isValidPathNotation } from '#/lib/prisma/pathNotation';
import { buildSearchPath } from '#/lib/prisma/whereClause/buildSearchPath';
import { fieldSearchOperator } from '#/lib/prisma/whereClause/fieldSearchOperator';

export const globalSearchConditions = ({
  search,
  searchPaths,
  searchableFields,
  model,
}: {
  search?: string;
  searchPaths?: string[];
  searchableFields: readonly string[];
  model: ModelName;
}): Record<string, unknown>[] => {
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

  return conditions;
};
