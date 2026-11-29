/**
 * @atlas
 * @kind hook
 * @partOf infrastructure:prisma
 * @uses none
 */
import {
  applyWriteDataOverPreviousRow,
  DbAction,
  type HookOptions,
  HookTiming,
  registerDbHook,
  SOFT_DELETE_MODELS,
} from '@template/db';
import { groupBy } from 'lodash-es';
import { changedPairs, UPDATE_AND_UPSERT_ACTIONS } from '#/hooks/shared/hookRows';
import { isSoftDeleteTransition } from '#/hooks/shared/softDeleteTransition';
import { reviveCascade, stampKey, tombstoneChildren } from '#/hooks/softDeleteCascade/cascade';
import { validateDeleteBehavior } from '#/hooks/softDeleteCascade/validateDeleteBehavior';

type Row = Record<string, unknown>;

// Tombstones cascade depth-first via hook re-entry so the whole subtree shares
// one tombstone timestamp. Revivals run as a topological parents-before-children
// cascade (`reviveCascade`) so multi-parent diamonds revive all parents before
// their join rows, guard against reviving under another tombstoned parent, and
// demote any colliding conditional singletons (`SINGLETON_ON_REVIVE`).
// Hard-deleted relations are gone for good unless they are derived from the
// parent (`REGENERATE_ON_REVIVE`).
//
// The rows of one write are grouped by stamp and cascaded as a batch, so a bulk
// tombstone of twenty parents walks each child table once, not twenty times. A
// tombstone groups by the stamp being written (one group); a revive groups by
// each row's prior stamp, which is what its children were buried with.
export const registerSoftDeleteCascadeHook = () => {
  validateDeleteBehavior();
  registerDbHook(
    'softDeleteCascade',
    SOFT_DELETE_MODELS,
    HookTiming.after,
    UPDATE_AND_UPSERT_ACTIONS,
    async (options: HookOptions) => {
      const { model, action, args } = options;
      const data = (
        action === DbAction.upsert
          ? (args as { update?: Row }).update
          : (args as { data?: Row }).data
      ) as Row | undefined;
      if (!data || !('deletedAt' in data)) return;

      const isReviving =
        applyWriteDataOverPreviousRow(undefined, { deletedAt: data.deletedAt }).deletedAt === null;

      const stamped = changedPairs(options).flatMap(({ result: row, previous }) => {
        if (!row) return [];
        if (isReviving && previous?.deletedAt != null) {
          return [{ key: stampKey(previous.deletedAt), stamp: previous.deletedAt, row }];
        }
        if (!isReviving && isSoftDeleteTransition(previous, row)) {
          return [{ key: stampKey(row.deletedAt), stamp: row.deletedAt, row }];
        }
        return [];
      });

      for (const entries of Object.values(groupBy(stamped, 'key'))) {
        const first = entries[0];
        if (!first) continue;
        const rows = entries.map((entry) => entry.row);
        await (isReviving
          ? reviveCascade(model, rows, first.stamp)
          : tombstoneChildren(model, rows, first.stamp));
      }
    },
  );
};
