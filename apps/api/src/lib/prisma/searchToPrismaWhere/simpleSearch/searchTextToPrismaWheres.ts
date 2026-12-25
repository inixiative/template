/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { fieldAtPath } from '@inixiative/field-map';
import type { ModelName } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { crossesToMany } from '@template/db/lens';
import { searchWordToPrismaOperators } from '#/lib/prisma/searchToPrismaWhere/simpleSearch/searchWordToPrismaOperators';
import type { PrismaWhere } from '#/lib/prisma/searchToPrismaWhere/types';

export const searchTextToPrismaWheres = ({
  search,
  searchablePaths,
  model,
}: {
  search?: string;
  searchablePaths: readonly string[];
  model: ModelName;
}): PrismaWhere[] => {
  const wheres: PrismaWhere[] = [];

  const searchedPaths = searchablePaths.filter((path) => !crossesToMany(model, path));

  if (search?.trim() && searchedPaths.length) {
    // Split on whitespace so "Phil Smith" matches a row where one field contains "Phil" and another
    // contains "Smith" — the whole string is rarely in one column. Each word ORs across the fields;
    // words AND together.
    for (const word of search.trim().split(/\s+/)) {
      const wordWheres = searchedPaths.flatMap((path) => {
        const field = fieldAtPath(prismaMap, model, path);
        const prismaOperators = field && searchWordToPrismaOperators(field, word);
        if (!prismaOperators) return [];
        return [
          path
            .split('.')
            .reduceRight<PrismaWhere>((nested, name) => ({ [name]: nested }), prismaOperators),
        ];
      });
      if (wordWheres.length) wheres.push({ OR: wordWheres });
    }
  }

  return wheres;
};
