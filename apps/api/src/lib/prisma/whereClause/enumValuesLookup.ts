/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses none
 */
import { getLensRoot, type LensNarrowing, projectLens } from '@inixiative/json-rules';
import { omitSensitiveFieldsFromLens } from '@template/db/lens/omitSensitiveFieldsFromLens';
import type { EnumValuesAt } from '#/lib/prisma/whereClause/types';

export const enumValuesLookup = (filterLens: LensNarrowing): EnumValuesAt => {
  const rootKey = getLensRoot(filterLens).model;
  const byPath = projectLens(omitSensitiveFieldsFromLens(filterLens));
  return (path) => {
    const segments = path.split('.');
    const fieldName = segments.pop() as string;
    const entry = byPath[[rootKey, ...segments].join('.')]?.fields[fieldName];
    return entry?.kind === 'enum' ? entry.values : undefined;
  };
};
