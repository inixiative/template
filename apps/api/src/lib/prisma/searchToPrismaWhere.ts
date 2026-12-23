/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses none
 */
import { getLensRoot, type LensNarrowing, lensVisit } from '@inixiative/json-rules';
import { toModelName } from '@template/db';
import { searchablePaths } from '@template/db/lens';
import { omitSensitiveFieldsFromLens } from '@template/db/lens/omitSensitiveFieldsFromLens';
import { memoize } from 'es-toolkit';
import { bracketQueryToPrismaWheres } from '#/lib/prisma/searchToPrismaWhere/advancedSearch/bracketQueryToPrismaWheres';
import { searchTextToPrismaWheres } from '#/lib/prisma/searchToPrismaWhere/simpleSearch/searchTextToPrismaWheres';
import type { BracketQueryContext, PrismaWhere } from '#/lib/prisma/searchToPrismaWhere/types';
import type { BracketQueryRecord } from '#/lib/utils/parseBracketNotation';

type SearchToPrismaWhereOptions = {
  filterLens: LensNarrowing;
  search?: string;
  searchFields?: BracketQueryRecord;
  searchPaths?: string[];
  // Superadmin: any schema field may be filtered (coercion + op validation still apply).
  allowAnyField?: boolean;
  orNullFields?: string[];
};

export const searchToPrismaWhere = ({
  filterLens,
  search,
  searchFields = {},
  searchPaths,
  allowAnyField = false,
  orNullFields = [],
}: SearchToPrismaWhereOptions): PrismaWhere => {
  const model = toModelName(getLensRoot(filterLens).model);
  const searchableLens = omitSensitiveFieldsFromLens(filterLens);
  const context: BracketQueryContext = {
    lensFieldsAt: memoize((relationPath) => lensVisit(searchableLens, relationPath)?.fields ?? {}),
    searchablePaths: searchablePaths(filterLens),
    allowAnyField,
    orNullFields,
    fuzzyFilterCount: { count: 0 },
  };
  const wheres = [
    ...searchTextToPrismaWheres({
      search,
      searchPaths,
      searchablePaths: context.searchablePaths,
      model,
    }),
    ...bracketQueryToPrismaWheres(searchFields, model, context),
  ];
  return wheres.length ? { AND: wheres } : {};
};
