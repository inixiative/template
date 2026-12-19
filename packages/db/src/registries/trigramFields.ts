/**
 * @atlas
 * @kind registry
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { FieldRegistry } from '@template/db/registries/fieldRegistry';

// Columns backed by PostgreSQL trigram GIN indexes (`<Model>_<column>_trgm_idx`, `gin_trgm_ops`).
// Every entry is asserted against live `pg_indexes` in `trigramIndexes.test.ts` and gates
// which columns may opt into `similar` / `wordSimilar` trigram search operators.
export const TRIGRAM_FIELDS: FieldRegistry = {
  Artifact: ['name'],
  Contact: ['valueKey', 'label'],
  EmailComponent: ['slug'],
  EmailTemplate: ['name', 'subject', 'slug'],
  Integration: ['name'],
  IntegrationFamily: ['name'],
  IntegrationResource: ['name'],
  Organization: ['name', 'slug'],
  Project: ['name'],
  Segment: ['name', 'description'],
  Setting: ['key', 'valueText'],
  Space: ['name', 'slug'],
  Tag: ['name'],
  TagCategory: ['name'],
  Token: ['name'],
  User: ['email', 'name', 'displayName'],
};

export const isTrigramField = (model: string, field: string): boolean =>
  (TRIGRAM_FIELDS[model] ?? []).includes(field);
