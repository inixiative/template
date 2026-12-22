/**
 * @atlas
 * @kind type
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { FieldEntry } from '@inixiative/field-map';
import type { LensNarrowing } from '@inixiative/json-rules';
import type { ModelName } from '@template/db';

export type BracketQueryContext = {
  searchableLens: LensNarrowing;
  searchableFields: readonly string[];
  skipFieldValidation: boolean;
  orNullFields: readonly string[];
  fuzzyFilterCount: { count: number };
};

export type FilteredField = {
  model: ModelName;
  name: string;
  field: FieldEntry;
  path: string;
  prefix: string;
};
