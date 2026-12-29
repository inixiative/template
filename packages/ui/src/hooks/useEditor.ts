/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses none
 */
import {
  EDITOR_FIELD,
  type EditorDraftOf,
  type EditorFieldBrand,
  type EditorKeyOf,
  type EditorName,
  type EditorPartyOf,
  editorKey,
  useAppStore,
} from '@template/ui/store';
import { brandEditorHandler } from '@template/ui/store/editors/editorField';
import type {
  EditorEntry,
  EditorNamespace,
  EditorUpdateOptions,
} from '@template/ui/store/types/editors';
import { type ChangeEvent, useCallback, useMemo } from 'react';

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

export const useEditor = <K extends EditorName>(
  namespace: K,
  key: EditorKeyOf<K>,
  baseline: EditorDraftOf<K>,
) => {
  type T = EditorDraftOf<K>;
  type P = EditorPartyOf<K>;

  const stableKey = useMemo<EditorKeyOf<K>>(
    () => ({
      ownerKey: key.ownerKey,
      id: key.id,
      ...(key.party !== undefined ? { party: key.party } : {}),
    }),
    [key.ownerKey, key.id, key.party],
  );
  const serializedKey = useMemo(() => editorKey(stableKey), [stableKey]);
  const entry = useAppStore(
    (state) => state.editors[namespace].records[serializedKey] as EditorEntry<T, P> | undefined,
  );

  const readNamespace = useCallback(
    () => useAppStore.getState().editors[namespace] as unknown as EditorNamespace<T, P>,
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
    <F extends keyof T>(field: F): EditorValueFieldProps<T[F]> => ({
      [EDITOR_FIELD]: true,
      value: value[field],
      onChange: brandEditorHandler((next: T[F]) =>
        update({ [field]: next } as unknown as Partial<T>),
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
    isDirty: entry?.isDirty ?? false,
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
};
