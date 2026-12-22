/**
 * @atlas
 * @kind type
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { FieldEntry } from '@inixiative/field-map';
import type { ModelName } from '@template/db';

export type EnumValuesAt = (path: string) => readonly string[] | undefined;

export type SearchFieldsContext = {
  searchableFields: readonly string[];
  skipFieldValidation: boolean;
  enumValuesAt: EnumValuesAt;
  fuzzyFilterCount: { count: number };
};

export type FilteredField = {
  model: ModelName;
  name: string;
  field: FieldEntry;
  path: string;
  prefix: string;
};
