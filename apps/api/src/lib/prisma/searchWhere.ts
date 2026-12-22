/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses none
 */
import { getLensRoot, type LensNarrowing } from '@inixiative/json-rules';
import { toModelName } from '@template/db';
import { searchablePaths } from '@template/db/lens';
import { omitSensitiveFieldsFromLens } from '@template/db/lens/omitSensitiveFieldsFromLens';
import { bracketQueryConditions } from '#/lib/prisma/searchWhere/bracketQueryConditions';
import { searchTextConditions } from '#/lib/prisma/searchWhere/searchTextConditions';
import type { BracketQueryRecord } from '#/lib/utils/parseBracketNotation';

type SearchWhereOptions = {
  filterLens: LensNarrowing;
  search?: string;
  searchFields?: BracketQueryRecord;
  searchPaths?: string[];
  // Superadmin: any schema field may be filtered (coercion + op validation still apply).
  skipFieldValidation?: boolean;
  orNullFields?: string[];
};

export const searchWhere = ({
  filterLens,
  search,
  searchFields = {},
  searchPaths,
  skipFieldValidation = false,
  orNullFields = [],
}: SearchWhereOptions): Record<string, unknown> => {
  const model = toModelName(getLensRoot(filterLens).model);
  const searchableFields = searchablePaths(filterLens);
  const conditions = [
    ...searchTextConditions({ search, searchPaths, searchableFields, model }),
    ...bracketQueryConditions(searchFields, model, {
      searchableLens: omitSensitiveFieldsFromLens(filterLens),
      searchableFields,
      skipFieldValidation,
      orNullFields,
      fuzzyFilterCount: { count: 0 },
    }),
  ];
  return conditions.length ? { AND: conditions } : {};
};
