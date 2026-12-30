/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses none
 */
import { isEqualValue } from '@inixiative/json-rules';
import {
  type EDITOR_DRAFT,
  EDITOR_FIELD,
  type EditorDraftOf,
  type EditorFieldBrand,
  type EditorHasDefaultDraft,
  type EditorKeyOf,
  type EditorName,
  type EditorPartyOf,
  type EditorRequiresParty,
  editorDefaultDraft,
  editorKey,
  useAppStore,
} from '@template/ui/store';
import { brandEditorHandler } from '@template/ui/store/editors/editorField';
import { isStaleCleanEntry } from '@template/ui/store/editors/makeEditorSlice';
import type {
  EditorEntry,
  EditorNamespace,
  EditorUpdateOptions,
} from '@template/ui/store/types/editors';
import { type ChangeEvent, useCallback, useEffect, useMemo, useRef } from 'react';

type KeysOfType<T extends object, Value> = {
  [K in keyof T]-?: [Exclude<T[K], undefined | null>] extends [Value]
    ? [Value] extends [Exclude<T[K], undefined | null>]
      ? K
      : never
    : never;
}[keyof T];

export type EditorTextFieldProps = EditorFieldBrand & {
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
};

export type EditorValueFieldProps<V> = EditorFieldBrand & {
  value: V;
  onChange: (value: V) => void;
};

export type EditorCheckboxFieldProps = EditorFieldBrand & {
  checked: boolean;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
};

export type EditorHistoryHandle = {
  isDirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  reset: (toIndex?: number) => void;
};

export type EditorHandle<T> = EditorHistoryHandle & {
  value: T;
  markSaved: (saved: T, submitted?: T) => void;
  remove: () => void;
};

export type UseEditorResult<T extends object> = EditorHandle<T> & {
  index: number;
  versionCount: number;
  savedIndex: number | null;
  update: (patch: Partial<T>, options?: Omit<EditorUpdateOptions<T>, 'baseline'>) => void;
  textField: <F extends KeysOfType<T, string>>(field: F) => EditorTextFieldProps;
  valueField: <F extends keyof T>(
    field: F,
    options?: { commit?: boolean },
  ) => EditorValueFieldProps<T[F]>;
  checkboxField: <F extends KeysOfType<T, boolean>>(field: F) => EditorCheckboxFieldProps;
};

const useStableEditorKey = <K extends EditorName>(key: EditorKeyOf<K>) => {
  const serialized = editorKey(key);
  const ref = useRef<{ serialized: string; key: EditorKeyOf<K> }>({ serialized, key });
  if (ref.current.serialized !== serialized) {
    ref.current = { serialized, key };
  }
  return ref.current;
};

export function useEditor<K extends EditorName>(
  namespace: K,
  key: EditorKeyOf<K> & { id: typeof EDITOR_DRAFT },
  ...rest: EditorHasDefaultDraft<K> extends true
    ? [baseline?: EditorDraftOf<K>]
    : [baseline: EditorDraftOf<K>]
): UseEditorResult<EditorDraftOf<K>>;
export function useEditor<K extends EditorName>(
  namespace: K,
  key: EditorKeyOf<K>,
  baseline: EditorDraftOf<K>,
): UseEditorResult<EditorDraftOf<K>>;
export function useEditor<K extends EditorName>(
  namespace: K,
  key: EditorKeyOf<K>,
  baseline?: EditorDraftOf<K>,
): UseEditorResult<EditorDraftOf<K>> {
  type T = EditorDraftOf<K>;
  type P = EditorPartyOf<K>;
  type R = EditorRequiresParty<K>;

  const resolvedBaseline = useMemo(
    () => (baseline ?? editorDefaultDraft(namespace)) as T,
    [baseline, namespace],
  );
  const { serialized: serializedKey, key: stableKey } = useStableEditorKey(key);
  const entry = useAppStore(
    (state) => state.editors[namespace].records[serializedKey] as EditorEntry<T, P, R> | undefined,
  );

  const readNamespace = useCallback(
    () => useAppStore.getState().editors[namespace] as unknown as EditorNamespace<T, P, R>,
    [namespace],
  );

  const hasStaleCleanEntry = isStaleCleanEntry(entry, resolvedBaseline);
  const shouldClearStaleMarker = Boolean(
    entry && entry.staleBaseline !== undefined && isEqualValue(entry.baseline, resolvedBaseline),
  );

  useEffect(() => {
    if (!hasStaleCleanEntry && !shouldClearStaleMarker) return;
    readNamespace().syncBaseline(stableKey, resolvedBaseline);
  }, [hasStaleCleanEntry, shouldClearStaleMarker, readNamespace, stableKey, resolvedBaseline]);

  const update = useCallback(
    (patch: Partial<T>, options?: Omit<EditorUpdateOptions<T>, 'baseline'>) =>
      readNamespace().update(stableKey, patch, { ...options, baseline: resolvedBaseline }),
    [readNamespace, stableKey, resolvedBaseline],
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

  const activeEntry = hasStaleCleanEntry ? undefined : entry;
  const value = activeEntry
    ? (activeEntry.versions[activeEntry.index] ?? resolvedBaseline)
    : resolvedBaseline;
  const index = activeEntry?.index ?? 0;
  const versionCount = activeEntry?.versions.length ?? 1;
  const savedIndex = activeEntry ? activeEntry.savedIndex : 0;

  const textField = useCallback(
    <F extends KeysOfType<T, string>>(field: F): EditorTextFieldProps => ({
      [EDITOR_FIELD]: true,
      value: (value[field] as string | null | undefined) ?? '',
      onChange: brandEditorHandler((event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        update({ [field]: event.target.value } as unknown as Partial<T>),
      ),
    }),
    [value, update],
  );

  const valueField = useCallback(
    <F extends keyof T>(field: F, options?: { commit?: boolean }): EditorValueFieldProps<T[F]> => ({
      [EDITOR_FIELD]: true,
      value: value[field],
      onChange: brandEditorHandler((next: T[F]) =>
        update({ [field]: next } as unknown as Partial<T>, options),
      ),
    }),
    [value, update],
  );

  const checkboxField = useCallback(
    <F extends KeysOfType<T, boolean>>(field: F): EditorCheckboxFieldProps => ({
      [EDITOR_FIELD]: true,
      checked: Boolean(value[field]),
      onChange: brandEditorHandler((event: ChangeEvent<HTMLInputElement>) =>
        update({ [field]: event.target.checked } as unknown as Partial<T>, { commit: true }),
      ),
    }),
    [value, update],
  );

  return {
    value,
    index,
    versionCount,
    savedIndex,
    isDirty: activeEntry?.isDirty ?? false,
    canUndo: index > 0,
    canRedo: index < versionCount - 1,
    update,
    undo,
    redo,
    reset,
    markSaved,
    remove,
    textField,
    valueField,
    checkboxField,
  };
}
