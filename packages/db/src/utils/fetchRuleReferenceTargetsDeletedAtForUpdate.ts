/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { db } from '@template/db/client';
import { type RuleReference, referenceKey } from '@template/shared/rules';
import { uniqMap } from '@template/shared/utils/uniqMap';
import { sortBy } from 'es-toolkit';

export type RuleReferenceTargetDeletedState = { deletedAt: Date | null };

/**
 * The current state of every row the references name, locked for the rest of the transaction, so a
 * concurrent delete cannot land between reading a target and writing the edge that names it. A
 * purged or never-created row has no entry.
 *
 * Models are locked in name order, never in the order the rule lists them: two saves that name a
 * Segment and a Tag in opposite orders would otherwise each hold one and wait on the other. Within
 * a model the order is already canonical — a lock on `id IN (...)` is taken along the primary key.
 */
export const fetchRuleReferenceTargetsDeletedAtForUpdate = async (
  references: RuleReference[],
): Promise<Map<string, RuleReferenceTargetDeletedState>> => {
  const states = new Map<string, RuleReferenceTargetDeletedState>();
  for (const [model, group] of Map.groupBy(sortBy(references, ['model']), (item) => item.model)) {
    const rows = await db.withDeleted(() =>
      db.findForUpdate<{ id: string; deletedAt?: Date | null }>(model, {
        id: { in: uniqMap(group, (item) => item.id) },
      }),
    );
    for (const row of rows)
      states.set(referenceKey({ model, id: row.id }), { deletedAt: row.deletedAt ?? null });
  }
  return states;
};
