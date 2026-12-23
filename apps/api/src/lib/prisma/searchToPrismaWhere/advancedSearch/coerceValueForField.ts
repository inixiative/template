/**
 * @atlas
 * @kind transformer
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { FieldEntry } from '@inixiative/field-map';
import { makeError } from '#/lib/errors';
import { coerceValueToScalarType } from '#/lib/prisma/searchToPrismaWhere/advancedSearch/coerceValueToScalarType';

export const coerceValueForField = (field: FieldEntry, value: unknown, path: string): unknown => {
  if (value === null) return value;
  if (Array.isArray(value)) return value.map((item) => coerceValueForField(field, item, path));
  if (field.kind !== 'enum') return coerceValueToScalarType(field.type, value, path);
  if (typeof value === 'string' && (field.values?.includes(value) ?? true)) return value;
  throw makeError({
    status: 400,
    message: `Value '${String(value)}' is not valid for field '${path}'. Valid: ${field.values?.join(', ')}.`,
  });
};
