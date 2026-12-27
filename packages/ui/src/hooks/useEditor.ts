/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses none
 */
import { type EditorKey, editorKey, useAppStore } from '@template/ui/store';
import type {
  EditorEntry,
  EditorNamespace,
  EditorsNamespaces,
  EditorUpdateOptions,
} from '@template/ui/store/types/editors';
import { useCallback, useMemo } from 'react';

type EditorValueOf<K extends keyof EditorsNamespaces> =
  EditorsNamespaces[K] extends EditorNamespace<infer T> ? T : never;

export const useEditor = <K extends keyof EditorsNamespaces>(
  namespace: K,
  key: EditorKey,
  baseline: EditorValueOf<K>,
) => {
  type T = EditorValueOf<K>;

  const stableKey = useMemo<EditorKey>(
    () => ({
      ownerId: key.ownerId,
      id: key.id,
      ...(key.party !== undefined ? { party: key.party } : {}),
    }),
    [key.ownerId, key.id, key.party],
  );
  const serializedKey = useMemo(() => editorKey(stableKey), [stableKey]);
  const entry = useAppStore(
    (state) => state.editors[namespace].records[serializedKey] as EditorEntry<T> | undefined,
  );

  const readNamespace = useCallback(
    () => useAppStore.getState().editors[namespace] as unknown as EditorNamespace<T>,
    [namespace],
  );

  const update = useCallback(
    (patch: Partial<T>, options?: Omit<EditorUpdateOptions<T>, 'baseline'>) =>
      readNamespace().update(stableKey, patch, { ...options, baseline }),
    [readNamespace, stableKey, baseline],
  );

  const undo = useCallback(() => readNamespace().undo(stableKey), [readNamespace, stableKey]);
  const redo = useCallback(() => readNamespace().redo(stableKey), [readNamespace, stableKey]);
  const reset = useCallback(
    (toIndex?: number) => readNamespace().reset(stableKey, toIndex),
    [readNamespace, stableKey],
  );
  const markSaved = useCallback(
    (saved: T, submitted?: T) => readNamespace().markSaved(stableKey, saved, submitted),
    [readNamespace, stableKey],
  );
  const remove = useCallback(() => readNamespace().remove(stableKey), [readNamespace, stableKey]);

  const value = entry ? (entry.versions[entry.index] ?? baseline) : baseline;
  const index = entry?.index ?? 0;
  const versionCount = entry?.versions.length ?? 1;
  const savedIndex = entry ? entry.savedIndex : 0;

  return {
    value,
    index,
    versionCount,
    savedIndex,
    isDirty: entry?.isDirty ?? false,
    canUndo: index > 0,
    canRedo: index < versionCount - 1,
    update,
    undo,
    redo,
    reset,
    markSaved,
    remove,
  };
};
