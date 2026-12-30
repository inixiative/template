/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses none
 */
import { makeEditorSlice } from '@template/ui/store/editors/makeEditorSlice';
import { EDITOR_REGISTRY, type EditorName } from '@template/ui/store/editors/registry';
import type { AppStore } from '@template/ui/store/types';
import type {
  EditorNamespace,
  EditorsNamespaces,
  EditorsSlice,
} from '@template/ui/store/types/editors';
import { isEmptyObject, mapValues } from 'es-toolkit';
import type { StateCreator } from 'zustand';

const EDITOR_NAMES = Object.keys(EDITOR_REGISTRY) as EditorName[];

const clearNamespace = <T extends object, P extends string>(
  namespace: EditorNamespace<T, P>,
): EditorNamespace<T, P> =>
  isEmptyObject(namespace.records) ? namespace : { ...namespace, records: {} };

export const createEditorsSlice: StateCreator<AppStore, [], [], EditorsSlice> = (set, get) => {
  const namespaces = mapValues(EDITOR_REGISTRY, (definition, name) =>
    makeEditorSlice(
      name as EditorName,
      definition as (typeof EDITOR_REGISTRY)[EditorName],
      set,
      get,
    ),
  ) as unknown as EditorsNamespaces;

  return {
    editors: {
      ...namespaces,

      clearAll: () => {
        const current = get().editors;
        let changed = false;
        const cleared: Partial<Record<EditorName, EditorNamespace<object>>> = {};
        for (const name of EDITOR_NAMES) {
          const existing = current[name] as unknown as EditorNamespace<object>;
          const next = clearNamespace(existing);
          if (next !== existing) changed = true;
          cleared[name] = next;
        }
        if (!changed) return;
        set({
          editors: {
            ...current,
            ...(cleared as unknown as EditorsNamespaces),
          },
        });
      },
    },
  };
};
