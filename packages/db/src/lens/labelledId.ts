/**
 * @atlas
 * @kind constructor
 * @constructs lens
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { ModelNarrowing } from '@inixiative/json-rules';

/** A related row picked by its label and stored by its id. */
export const labelledId = (label = 'name'): ModelNarrowing => ({
  picks: ['id', label],
  sources: { id: { label } },
});
