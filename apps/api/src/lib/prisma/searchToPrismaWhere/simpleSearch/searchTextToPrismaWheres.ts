/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { fieldAtPath } from '@inixiative/field-map';
import {
  getLensRoot,
  type LensNarrowing,
  projectLens,
  toManyHop,
  walkLensPath,
} from '@inixiative/json-rules';
import { prismaMap } from '@template/db/generated/prismaMap';
import { buildNestedPath } from '#/lib/prisma/pathNotation';
import { searchWordToPrismaOperators } from '#/lib/prisma/searchToPrismaWhere/simpleSearch/searchWordToPrismaOperators';
import type { PrismaWhere } from '#/lib/prisma/searchToPrismaWhere/types';

const searchedPaths = (searchableLens: LensNarrowing): string[] => {
  const rootModel = getLensRoot(searchableLens).model;
  return Object.entries(projectLens(searchableLens)).flatMap(([visitPath, visit]) => {
    const relationPath = visitPath.slice(rootModel.length + 1);
    if (relationPath && toManyHop(walkLensPath(searchableLens, relationPath).hops)) return [];
    return Object.keys(visit.fields)
      .filter((field) => !Object.hasOwn(visit.sourceLabels, field))
      .map((field) => (relationPath ? `${relationPath}.${field}` : field));
  });
};

export const searchTextToPrismaWheres = ({
  search,
  searchableLens,
}: {
  search?: string;
  searchableLens: LensNarrowing;
}): PrismaWhere[] => {
  if (!search?.trim()) return [];

  const rootModel = getLensRoot(searchableLens).model;
  const searchedFields = searchedPaths(searchableLens).flatMap((path) => {
    const field = fieldAtPath(prismaMap, rootModel, path);
    return field ? [{ path, field }] : [];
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
