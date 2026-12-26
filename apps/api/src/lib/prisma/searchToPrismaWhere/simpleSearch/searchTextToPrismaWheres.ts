/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { type LensNarrowing, lensVisit, toManyHop, walkLensPath } from '@inixiative/json-rules';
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
    const lastHop = hops.at(-1);
    if (!lastHop || toManyHop(hops.slice(0, -1))) return [];
    const { sourceLabels } = lensVisit(filterLens, lastHop.relPath.join('.')) ?? {};
    return sourceLabels?.[lastHop.field] ? [] : [{ path, field: lastHop.entry }];
  });

  // Split on whitespace so "Phil Smith" matches a row where one field contains "Phil" and another
  // contains "Smith" — the whole string is rarely in one column. Each word ORs across the fields;
  // words AND together. A lens with no text to search leaves an empty OR, which matches no row.
  return search
    .trim()
    .split(/\s+/)
    .map((word) => ({
      OR: searchedFields.flatMap(({ path, field }) => {
        const prismaOperators = searchWordToPrismaOperators(field, word);
        return prismaOperators ? [buildNestedPath(path, prismaOperators)] : [];
      }),
    }));
};
