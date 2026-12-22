/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses none
 */
import { getLensRoot, type LensNarrowing } from '@inixiative/json-rules';
import { toModelName } from '@template/db';
import { searchablePaths } from '@template/db/lens';
import { enumValuesLookup } from '#/lib/prisma/whereClause/enumValuesLookup';
import { globalSearchConditions } from '#/lib/prisma/whereClause/globalSearchConditions';
import { searchFieldsWhere } from '#/lib/prisma/whereClause/searchFieldsWhere';
import { whereConditions } from '#/lib/prisma/whereClause/whereConditions';
import type { BracketQueryRecord } from '#/lib/utils/parseBracketNotation';

type BuildWhereOptions = {
  filterLens: LensNarrowing;
  search?: string;
  searchFields?: BracketQueryRecord;
  searchPaths?: string[];
  // Superadmin: skips the picks whitelist (coercion + op validation still apply).
  skipFieldValidation?: boolean;
  filters?: Record<string, unknown>;
  orNullFields?: string[];
};

export const buildWhereClause = (options: BuildWhereOptions): Record<string, unknown> => {
  const {
    filterLens,
    search,
    searchFields,
    searchPaths,
    skipFieldValidation = false,
    filters = {},
    orNullFields = [],
  } = options;
  const lens = getLensRoot(filterLens);
  const model = toModelName(lens.model);
  const searchableFields = searchablePaths(filterLens);
  const conditions = globalSearchConditions({ search, searchPaths, searchableFields, model });

  if (searchFields && (searchableFields.length || skipFieldValidation)) {
    const transformed = searchFieldsWhere(searchFields, model, {
      searchableFields,
      skipFieldValidation,
      enumValuesAt: enumValuesLookup(filterLens),
      fuzzyFilterCount: { count: 0 },
    });
    conditions.push(...whereConditions(transformed, orNullFields));
  }

  return {
    ...filters,
    ...(conditions.length > 0 ? { AND: conditions } : {}),
  };
};
