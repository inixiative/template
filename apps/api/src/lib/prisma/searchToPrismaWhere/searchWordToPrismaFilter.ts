/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { FieldEntry } from '@inixiative/field-map';
import { dialect } from '@template/db/lens';
import { escapeLikePattern } from '#/lib/prisma/searchToPrismaWhere/escapeLikePattern';
import type { PrismaFilter } from '#/lib/prisma/searchToPrismaWhere/types';

// Prisma has no universal substring op: String → contains, String[] → has,
// Json → string_contains; anything else is not text-searchable → undefined.
export const searchWordToPrismaFilter = (
  field: FieldEntry,
  word: string,
): PrismaFilter | undefined => {
  if (field.kind !== 'scalar') return undefined;
  if (field.type === 'String') {
    if (field.isList) return dialect.supportsScalarListSearch ? { has: word } : undefined;
    const contains = escapeLikePattern(word);
    return dialect.stringMode ? { contains, mode: dialect.stringMode } : { contains };
  }
  if (field.type === 'Json') return { string_contains: escapeLikePattern(word) };
  return undefined;
};
