/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import type { FieldEntry } from '@inixiative/field-map';
import { hasColumn, own } from '@inixiative/field-map';
import { db, type ModelName } from '@template/db';
import type { BracketFieldReference } from '@template/shared/bracketQuery';
import { makeError } from '#/lib/errors';
import { validateSearchableField } from '#/lib/prisma/searchToPrismaWhere/advancedSearch/validateSearchableField';
import type { BracketQueryContext, QueriedField } from '#/lib/prisma/searchToPrismaWhere/types';

const fieldTypeLabelWithEnum = (field: FieldEntry): string =>
  field.kind === 'enum' ? `enum ${field.type}` : field.type;

export const bracketFieldReferenceToPrismaFieldReference = (
  fieldReference: BracketFieldReference,
  operator: string,
  { model, field, path, relationPath }: QueriedField,
  context: BracketQueryContext,
): unknown => {
  const targetFieldName = fieldReference.$field;
  if (targetFieldName.includes('.')) {
    throw makeError({
      status: 400,
      message: `Field reference '${targetFieldName}' crosses out of ${model}. Field references only support fields on the same model.`,
    });
  }

  const targetField = validateSearchableField(model, relationPath, targetFieldName, context);
  if (!hasColumn(targetField)) {
    throw makeError({
      status: 400,
      message: `Field reference '${targetFieldName}' is not a scalar or enum field on ${model}.`,
    });
  }
  if (field.kind !== targetField.kind || field.type !== targetField.type || targetField.isList) {
    throw makeError({
      status: 400,
      message: `Field reference '${targetFieldName}' (${fieldTypeLabelWithEnum(targetField)}) does not match '${path}' (${fieldTypeLabelWithEnum(field)}).`,
    });
  }

  const prismaFieldReference = own(
    db.delegate(model).fields as Record<string, unknown>,
    targetFieldName,
  );
  // why: Prisma 7's scalar `not` takes nested operators (`{ equals: <prismaFieldReference> }`), not a bare FieldRef.
  return operator === 'not' ? { equals: prismaFieldReference } : prismaFieldReference;
};
