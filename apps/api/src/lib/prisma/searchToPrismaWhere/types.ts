/**
 * @atlas
 * @kind type
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { FieldEntry } from '@inixiative/field-map';
import type { FieldMapEntry } from '@inixiative/json-rules';
import type { ModelName } from '@template/db';

// What Prisma takes for one field or relation: `{ contains: 'phil' }`, `{ some: { … } }`.
export type PrismaFilter = Record<string, unknown>;

// A condition on the whole record, keyed by field: `{ name: { contains: 'phil' } }`.
export type PrismaWhere = Record<string, unknown>;

export type BracketQueryContext = {
  lensFieldsAt: (relationPath: string) => Readonly<Record<string, FieldMapEntry>>;
  searchableFields: readonly string[];
  allowAnyField: boolean;
  orNullFields: readonly string[];
  fuzzyFilterCount: { count: number };
};

export type QueriedField = {
  model: ModelName;
  name: string;
  field: FieldEntry;
  path: string;
  relationPath: string;
};
