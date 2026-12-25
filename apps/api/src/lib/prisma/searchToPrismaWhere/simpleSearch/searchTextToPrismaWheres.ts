/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { fieldAtPath } from '@inixiative/field-map';
import { type LensNarrowing, toManyHop, walkLensPath } from '@inixiative/json-rules';
import type { ModelName } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { buildNestedPath } from '#/lib/prisma/pathNotation';
import { searchWordToPrismaOperators } from '#/lib/prisma/searchToPrismaWhere/simpleSearch/searchWordToPrismaOperators';
import type { PrismaWhere } from '#/lib/prisma/searchToPrismaWhere/types';

export const searchTextToPrismaWheres = ({
  search,
  filterLens,
  searchablePaths,
  model,
}: {
  search?: string;
  filterLens: LensNarrowing;
  searchablePaths: readonly string[];
  model: ModelName;
}): PrismaWhere[] => {
  if (!search?.trim()) return [];

  const searchedPaths = searchablePaths.filter(
    (path) => !toManyHop(walkLensPath(filterLens, path).hops.slice(0, -1)),
  );

  // Split on whitespace so "Phil Smith" matches a row where one field contains "Phil" and another
  // contains "Smith" — the whole string is rarely in one column. Each word ORs across the fields;
  // words AND together.
  return search
    .trim()
    .split(/\s+/)
    .flatMap((word) => {
      const wordWheres = searchedPaths.flatMap((path) => {
        const field = fieldAtPath(prismaMap, model, path);
        const prismaOperators = field && searchWordToPrismaOperators(field, word);
        return prismaOperators ? [buildNestedPath(path, prismaOperators)] : [];
      });
      return wordWheres.length ? [{ OR: wordWheres }] : [];
    });
};
