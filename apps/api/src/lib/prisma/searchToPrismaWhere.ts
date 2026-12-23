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
import { memoize } from 'lodash-es';
import { bracketQueryToPrismaWheres } from '#/lib/prisma/searchToPrismaWhere/bracketQueryToPrismaWheres';
import { searchTextToPrismaWheres } from '#/lib/prisma/searchToPrismaWhere/searchTextToPrismaWheres';
import type { PrismaWhere } from '#/lib/prisma/searchToPrismaWhere/types';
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
  const searchableFields = searchablePaths(filterLens);
  const searchableLens = omitSensitiveFieldsFromLens(filterLens);
  const wheres = [
    ...searchTextToPrismaWheres({ search, searchPaths, searchableFields, model }),
    ...bracketQueryToPrismaWheres(searchFields, model, {
      lensFieldsAt: memoize(
        (relationPath) => lensVisit(searchableLens, relationPath)?.fields ?? {},
      ),
      searchableFields,
      allowAnyField,
      orNullFields,
      fuzzyFilterCount: { count: 0 },
    }),
  ];
  return wheres.length ? { AND: wheres } : {};
};
