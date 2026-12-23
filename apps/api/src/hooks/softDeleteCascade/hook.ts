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
import { groupBy } from 'es-toolkit';
import { changedPairs, UPDATE_AND_UPSERT_ACTIONS } from '#/hooks/shared/hookRows';
import { isSoftDeleteTransition } from '#/hooks/shared/softDeleteTransition';
import type { CascadeRow } from '#/hooks/softDeleteCascade/fkWhere';
import { deletedAtKey, reviveCascade } from '#/hooks/softDeleteCascade/reviveCascade';
import { tombstoneChildren } from '#/hooks/softDeleteCascade/tombstoneChildren';
import { validateDeleteBehavior } from '#/hooks/softDeleteCascade/validateDeleteBehavior';

// Tombstones cascade depth-first via hook re-entry so the whole subtree shares
// one `deletedAt` timestamp. Revivals run as a topological parents-before-children
// cascade (`reviveCascade`) so multi-parent diamonds revive all parents before
// their join rows, guard against reviving under another tombstoned parent, and
// demote any colliding conditional singletons (`SINGLETON_ON_REVIVE`).
// Hard-deleted relations are gone for good unless they are derived from the
// parent (`REGENERATE_ON_REVIVE`).
//
// The rows of one write are grouped by `deletedAt` and cascaded as a batch, so a
// bulk tombstone of twenty parents walks each child table once, not twenty times.
// A tombstone groups by the `deletedAt` being written (one group); a revive groups
// by each row's prior `deletedAt`, which is what its children were buried with.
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
          ? (args as { update?: CascadeRow }).update
          : (args as { data?: CascadeRow }).data
      ) as CascadeRow | undefined;
      if (!data || !('deletedAt' in data)) return;

      const isReviving =
        applyWriteDataOverPreviousRow(undefined, { deletedAt: data.deletedAt }).deletedAt === null;

      const rowsByDeletedAt = changedPairs(options).flatMap(({ result: row, previous }) => {
        if (!row) return [];
        if (isReviving && previous?.deletedAt != null) {
          return [{ key: deletedAtKey(previous.deletedAt), deletedAt: previous.deletedAt, row }];
        }
        if (!isReviving && isSoftDeleteTransition(previous, row)) {
          return [{ key: deletedAtKey(row.deletedAt), deletedAt: row.deletedAt, row }];
        }
        return [];
      });

      for (const entries of Object.values(groupBy(rowsByDeletedAt, (item) => item.key))) {
        const first = entries[0];
        if (!first) continue;
        const rows = entries.map((entry) => entry.row);
        await (isReviving
          ? reviveCascade(model, rows, first.deletedAt)
          : tombstoneChildren(model, rows, first.deletedAt));
      }
    },
  );
};
