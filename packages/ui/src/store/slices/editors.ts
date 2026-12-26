/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses none
 */
import { makeEditorSlice } from '@template/ui/store/editors/makeEditorSlice';
import type { AppStore } from '@template/ui/store/types';
import type { EditorNamespace, EditorsSlice } from '@template/ui/store/types/editors';
import { isEmptyObject } from 'es-toolkit';
import type { StateCreator } from 'zustand';

const clearNamespace = <T extends object>(namespace: EditorNamespace<T>): EditorNamespace<T> =>
  isEmptyObject(namespace.records) ? namespace : { ...namespace, records: {} };

export const createEditorsSlice: StateCreator<AppStore, [], [], EditorsSlice> = (set, get) => ({
  editors: {
    emailTemplate: makeEditorSlice('emailTemplate', set, get),
    emailComponent: makeEditorSlice('emailComponent', set, get),
    segment: makeEditorSlice('segment', set, get),

    clearAll: () => {
      const current = get().editors;
      const emailTemplate = clearNamespace(current.emailTemplate);
      const emailComponent = clearNamespace(current.emailComponent);
      const segment = clearNamespace(current.segment);
      if (
        emailTemplate === current.emailTemplate &&
        emailComponent === current.emailComponent &&
        segment === current.segment
      ) {
        return;
      }
      set({ editors: { ...current, emailTemplate, emailComponent, segment } });
    },
  },
});
