/**
 * @atlas
 * @kind transformer
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { FieldEntry } from '@inixiative/field-map';

export const fieldTypeLabel = (field: FieldEntry): string =>
  field.kind === 'enum' ? 'enum' : field.type;
