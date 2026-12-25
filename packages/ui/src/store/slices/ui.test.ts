import { beforeEach, describe, expect, it } from 'bun:test';
import { createTestStore } from '@template/ui/test';
import { createElement } from 'react';

describe('ui slice', () => {
  let store: ReturnType<typeof createTestStore>;

  beforeEach(() => {
    store = createTestStore();
  });

  describe('initial state', () => {
    it('should have correct initial values', () => {
      const { ui } = store.getState();

      expect(ui.theme).toBe('system');
      expect(ui.appName).toBe('App');
      expect(ui.shortName).toBe('Template');
      expect(ui.description).toBe('TanStack Router + React Aria + Tailwind');
    });
  });

  describe('setTheme', () => {
    it('should update theme to system', () => {
      // Set to dark first
      store.getState().ui.setTheme('dark');
      expect(store.getState().ui.theme).toBe('dark');

      // Set back to system
      store.getState().ui.setTheme('system');
      expect(store.getState().ui.theme).toBe('system');
    });

    it('should preserve other UI state when updating theme', () => {
      store.setState({
        ui: {
          ...store.getState().ui,
          appName: 'Renamed',
        },
      });

      store.getState().ui.setTheme('dark');

      const { ui } = store.getState();
      expect(ui.theme).toBe('dark');
      expect(ui.appName).toBe('Renamed');
    });
  });

  describe('confirm', () => {
    it('waits for the answer and then puts the confirmation away', async () => {
      const { confirm, answerConfirmation } = store.getState().ui;
      const confirmation = createElement('p', null, 'Delete it?');
      const answer = confirm(confirmation);
      expect(store.getState().ui.pendingConfirmation?.confirmation).toBe(confirmation);

      answerConfirmation(true);
      expect(await answer).toBe(true);
      expect(store.getState().ui.pendingConfirmation).toBeNull();
    });

    it('answers no to a confirmation that another one replaces', async () => {
      const { confirm, answerConfirmation } = store.getState().ui;
      const first = confirm(createElement('p', null, 'First?'));
      const second = confirm(createElement('p', null, 'Second?'));
      expect(await first).toBe(false);

      answerConfirmation(true);
      expect(await second).toBe(true);
    });
  });
});
