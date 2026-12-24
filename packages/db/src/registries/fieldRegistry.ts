/**
 * @atlas
 * @kind registry
 * @partOf infrastructure:prisma
 * @uses none
 */
import { uniq } from 'es-toolkit';

export type FieldRegistry = Record<string, string[]>;

export const unionRegistries = (...registries: FieldRegistry[]): FieldRegistry => {
  const merged: FieldRegistry = {};
  for (const registry of registries) {
    for (const [model, fields] of Object.entries(registry)) {
      merged[model] = uniq([...(merged[model] ?? []), ...fields]);
    }
  }
  return merged;
};
