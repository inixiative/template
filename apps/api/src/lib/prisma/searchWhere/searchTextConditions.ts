/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { fieldAtPath } from '@inixiative/field-map';
import type { ModelName } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { makeError } from '#/lib/errors';
import { buildSearchPath } from '#/lib/prisma/searchWhere/buildSearchPath';
import { fieldSearchOperator } from '#/lib/prisma/searchWhere/fieldSearchOperator';

export const searchTextConditions = ({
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
        message: `searchWhere: searchPaths entry '${path}' is not a searchable path of the ${model} lens.`,
      });
    }
  }
  const searchedPaths = searchPaths ?? searchableFields;

  if (search?.trim() && searchedPaths.length) {
    // Split on whitespace so "Phil Smith" matches a row where one field contains "Phil" and another
    // contains "Smith" — the whole string is rarely in one column. Each token ORs across the fields;
    // tokens AND together.
    for (const token of search.trim().split(/\s+/)) {
      const searchConditions = searchedPaths.flatMap((path) => {
        const def = fieldAtPath(prismaMap, model, path);
        const clause = def && fieldSearchOperator(def, token);
        return clause ? [buildSearchPath(model, path, clause)] : [];
      });
      if (searchConditions.length) conditions.push({ OR: searchConditions });
    }
  }

  return conditions;
};
