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
export const validateSearchableField = (
  model: ModelName,
  relationPath: string,
  name: string,
  { lensFieldsAt, searchablePaths, allowAnyField }: BracketQueryContext,
): FieldEntry => {
  const lensField = own(lensFieldsAt(relationPath), name);
  if (lensField) return lensField as FieldEntry;
  const schemaField = fieldOf(prismaMap, model, name);
  if (allowAnyField && schemaField) return schemaField;
  const path = relationPath ? `${relationPath}.${name}` : name;
  throw makeError({
    status: 400,
    message: allowAnyField
      ? `Field '${path}' does not exist on ${model}.`
      : `Field '${path}' is not searchable. Allowed fields: ${searchablePaths.join(', ')}`,
  });
};
