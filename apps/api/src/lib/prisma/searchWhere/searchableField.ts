/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses none
 */
import { type FieldEntry, fieldOf, own } from '@inixiative/field-map';
import { lensVisit } from '@inixiative/json-rules';
import type { ModelName } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { makeError } from '#/lib/errors';
import type { BracketQueryContext } from '#/lib/prisma/searchWhere/types';

// The lens's own entry for a field, enum values narrowed. A superadmin may name any schema field.
export const searchableField = (
  model: ModelName,
  prefix: string,
  name: string,
  { searchableLens, searchableFields, skipFieldValidation }: BracketQueryContext,
): FieldEntry => {
  const field =
    own(lensVisit(searchableLens, prefix)?.fields ?? {}, name) ??
    (skipFieldValidation ? fieldOf(prismaMap, model, name) : undefined);
  if (field) return field as FieldEntry;
  const path = prefix ? `${prefix}.${name}` : name;
  throw makeError({
    status: 400,
    message: skipFieldValidation
      ? `Field '${path}' does not exist on ${model}.`
      : `Field '${path}' is not searchable. Allowed fields: ${searchableFields.join(', ')}`,
  });
};
