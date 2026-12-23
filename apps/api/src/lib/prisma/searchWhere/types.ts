/**
 * @atlas
 * @kind type
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { FieldEntry } from '@inixiative/field-map';
import type { FieldMapEntry } from '@inixiative/json-rules';
import type { ModelName } from '@template/db';

export type BracketQueryContext = {
  lensFieldsAt: (relationPath: string) => Readonly<Record<string, FieldMapEntry>>;
  searchableFields: readonly string[];
  allowAnyField: boolean;
  orNullFields: readonly string[];
  fuzzyFilterCount: { count: number };
};

export type FilteredField = {
  model: ModelName;
  name: string;
  field: FieldEntry;
  path: string;
  relationPath: string;
};
