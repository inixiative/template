/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses none
 */
import { makeError } from '#/lib/errors';
import type { SearchFieldsContext } from '#/lib/prisma/whereClause/types';

export const assertFieldSearchable = (
  path: string,
  { searchableFields, skipFieldValidation }: SearchFieldsContext,
): void => {
  if (skipFieldValidation || searchableFields.includes(path)) return;
  throw makeError({
    status: 400,
    message: `Field '${path}' is not searchable. Allowed fields: ${searchableFields.join(', ')}`,
  });
};
