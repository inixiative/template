/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses none
 */
import { type FieldEntry, fieldOf, own } from '@inixiative/field-map';
import type { ModelName } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { makeError } from '#/lib/errors';
import type { BracketQueryContext } from '#/lib/prisma/searchToPrismaWhere/types';

// The lens's own entry for a field, enum values narrowed. A superadmin may name any schema field.
export const searchableFieldOrThrow = (
  model: ModelName,
  relationPath: string,
  name: string,
  { lensFieldsAt, searchableFields, allowAnyField }: BracketQueryContext,
): FieldEntry => {
  const field =
    own(lensFieldsAt(relationPath), name) ??
    (allowAnyField ? fieldOf(prismaMap, model, name) : undefined);
  if (field) return field as FieldEntry;
  const path = relationPath ? `${relationPath}.${name}` : name;
  throw makeError({
    status: 400,
    message: allowAnyField
      ? `Field '${path}' does not exist on ${model}.`
      : `Field '${path}' is not searchable. Allowed fields: ${searchableFields.join(', ')}`,
  });
};
