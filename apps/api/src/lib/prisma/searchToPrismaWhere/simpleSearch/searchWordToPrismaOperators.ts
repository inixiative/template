/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses none
 */
import { type FieldEntry, isScalarField } from '@inixiative/field-map';
import { dialect } from '@template/db/lens';
import { escapeLikePattern } from '#/lib/prisma/searchToPrismaWhere/escapeLikePattern';
import type { PrismaOperators } from '#/lib/prisma/searchToPrismaWhere/types';

// Prisma has no universal substring op: String → contains, String[] → has,
// Json → string_contains; anything else, an id included, is not text-searchable → undefined.
export const searchWordToPrismaOperators = (
  field: FieldEntry,
  word: string,
): PrismaOperators | undefined => {
  if (!isScalarField(field) || field.isId) return undefined;
  if (field.type === 'String') {
    if (field.isList) return dialect.supportsScalarListSearch ? { has: word } : undefined;
    const contains = escapeLikePattern(word);
    return dialect.stringMode ? { contains, mode: dialect.stringMode } : { contains };
  }
  if (field.type === 'Json') return { string_contains: escapeLikePattern(word) };
  return undefined;
};
