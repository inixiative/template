/**
 * @atlas
 * @kind config
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { ModelNarrowing } from '@inixiative/json-rules';

export const pickedByName: ModelNarrowing = {
  picks: ['id', 'name'],
  sources: { id: { label: 'name' } },
};
