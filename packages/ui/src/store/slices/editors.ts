/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses none
 */
import { makeEditorSlice } from '@template/ui/store/editors/makeEditorSlice';
import type { AppStore } from '@template/ui/store/types';
import type { EditorsNamespaces, EditorsSlice } from '@template/ui/store/types/editors';
import { isEmptyObject, omit } from 'es-toolkit';
import type { StateCreator } from 'zustand';

const EDITOR_NAMESPACE_KEYS = [
  'emailTemplate',
] as const satisfies readonly (keyof EditorsNamespaces)[];

export const clearedEditorsState = (
  editors: EditorsSlice['editors'],
): EditorsSlice['editors'] | null => {
  let changed = false;
  const next = { ...editors };
  for (const key of EDITOR_NAMESPACE_KEYS) {
    if (isEmptyObject(editors[key].records)) continue;
    next[key] = { ...editors[key], records: {} };
    changed = true;
  }
  return changed ? next : null;
};

export const prunedEditorsState = (
  editors: EditorsSlice['editors'],
  revokedOwnerIds: ReadonlySet<string>,
): EditorsSlice['editors'] | null => {
  if (revokedOwnerIds.size === 0) return null;
  let changed = false;
  const next = { ...editors };
  for (const key of EDITOR_NAMESPACE_KEYS) {
    const records = editors[key].records;
    const toRemove = Object.keys(records).filter((serializedKey) =>
      revokedOwnerIds.has(records[serializedKey].key.ownerId),
    );
    if (toRemove.length === 0) continue;
    next[key] = { ...editors[key], records: omit(records, toRemove) };
    changed = true;
  }
  return changed ? next : null;
};

export const createEditorsSlice: StateCreator<AppStore, [], [], EditorsSlice> = (set, get) => ({
  editors: {
    emailTemplate: makeEditorSlice('emailTemplate', set, get),

    clearAll: () => {
      const next = clearedEditorsState(get().editors);
      if (next) set({ editors: next });
    },

    pruneOwners: (ownerIds: ReadonlySet<string>) => {
      const next = prunedEditorsState(get().editors, ownerIds);
      if (next) set({ editors: next });
    },
  },
});
