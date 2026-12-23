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
import { nestPrismaFilterUnderPath } from '#/lib/prisma/searchWhere/nestPrismaFilterUnderPath';
import { searchWordToPrismaFilter } from '#/lib/prisma/searchWhere/searchWordToPrismaFilter';

export const searchTextToWheres = ({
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
  const wheres: Record<string, unknown>[] = [];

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
    // contains "Smith" — the whole string is rarely in one column. Each word ORs across the fields;
    // words AND together.
    for (const word of search.trim().split(/\s+/)) {
      const wordWheres = searchedPaths.flatMap((path) => {
        const field = fieldAtPath(prismaMap, model, path);
        const prismaFilter = field && searchWordToPrismaFilter(field, word);
        return prismaFilter ? [nestPrismaFilterUnderPath(model, path, prismaFilter)] : [];
      });
      if (wordWheres.length) wheres.push({ OR: wordWheres });
    }
  }

  return wheres;
};
