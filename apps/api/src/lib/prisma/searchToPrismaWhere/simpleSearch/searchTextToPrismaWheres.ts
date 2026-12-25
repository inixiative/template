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

const hasSourceLabel = (filterLens: LensNarrowing, path: string): boolean => {
  const segments = path.split('.');
  const relationPath = segments.slice(0, -1).join('.');
  return Object.hasOwn(
    lensVisit(filterLens, relationPath)?.sourceLabels ?? {},
    segments.at(-1) as string,
  );
};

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
    if (!field || toManyHop(hops.slice(0, -1)) || hasSourceLabel(filterLens, path)) return [];
    return [{ path, field }];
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
