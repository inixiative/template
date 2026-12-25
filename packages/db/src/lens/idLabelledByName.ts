/**
 * @atlas
 * @kind config
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { ModelNarrowing } from '@inixiative/json-rules';

export const idLabelledByName: ModelNarrowing = {
  picks: ['id', 'name'],
  sources: { id: { label: 'name' } },
};
