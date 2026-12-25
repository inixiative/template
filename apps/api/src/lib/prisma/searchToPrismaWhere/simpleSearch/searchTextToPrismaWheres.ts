/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { type LensNarrowing, toManyHop, walkLensPath } from '@inixiative/json-rules';
import { buildNestedPath } from '#/lib/prisma/pathNotation';
import { searchWordToPrismaOperators } from '#/lib/prisma/searchToPrismaWhere/simpleSearch/searchWordToPrismaOperators';
import type { PrismaWhere } from '#/lib/prisma/searchToPrismaWhere/types';

export const searchTextToPrismaWheres = ({
  search,
  filterLens,
  searchablePaths,
}: {
  search?: string;
  filterLens: LensNarrowing;
  searchablePaths: readonly string[];
}): PrismaWhere[] => {
  if (!search?.trim()) return [];

  const searchedFields = searchablePaths.flatMap((path) => {
    const { hops } = walkLensPath(filterLens, path);
    const field = hops.at(-1)?.entry;
    return field && !toManyHop(hops.slice(0, -1)) ? [{ path, field }] : [];
  });

  // Split on whitespace so "Phil Smith" matches a row where one field contains "Phil" and another
  // contains "Smith" — the whole string is rarely in one column. Each word ORs across the fields;
  // words AND together.
  return search
    .trim()
    .split(/\s+/)
    .flatMap((word) => {
      const wordWheres = searchedFields.flatMap(({ path, field }) => {
        const prismaOperators = searchWordToPrismaOperators(field, word);
        return prismaOperators ? [buildNestedPath(path, prismaOperators)] : [];
      });
      return wordWheres.length ? [{ OR: wordWheres }] : [];
    });
};
