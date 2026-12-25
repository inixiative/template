/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses none
 */
import type { AppStore } from '@template/ui/store/types';
import type { UISlice } from '@template/ui/store/types/ui';
import type { StateCreator } from 'zustand';

export const createUISlice: StateCreator<AppStore, [], [], UISlice> = (set, get) => ({
  ui: {
    theme: 'system',
    projectName: import.meta.env.VITE_PROJECT_NAME || 'Template',
    appName: import.meta.env.VITE_APP_NAME || 'App',
    shortName: import.meta.env.VITE_APP_SHORT_NAME || 'Template',
    logo: import.meta.env.VITE_APP_LOGO_URL || '',
    description: import.meta.env.VITE_APP_DESCRIPTION || 'TanStack Router + React Aria + Tailwind',
    pendingConfirmation: null,

    setTheme: (theme) =>
      set((state) => ({
        ui: { ...state.ui, theme },
      })),

    confirm: (confirmation) => {
      get().ui.answerConfirmation(false);
      return new Promise((answer) =>
        set((state) => ({
          ui: {
            ...state.ui,
            pendingConfirmation: { confirmation, askedAt: performance.now(), answer },
          },
        })),
      );
    },

    answerConfirmation: (isConfirmed) => {
      get().ui.pendingConfirmation?.answer(isConfirmed);
      set((state) => ({
        ui: { ...state.ui, pendingConfirmation: null },
      }));
    },
  },
});
