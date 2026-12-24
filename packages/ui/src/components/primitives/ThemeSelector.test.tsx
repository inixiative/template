import { afterEach, beforeEach, expect, test } from 'bun:test';
import { ThemeSelector } from '@template/ui/components/primitives/ThemeSelector';
import { useAppStore } from '@template/ui/store';
import type { Theme } from '@template/ui/store/types/ui';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';

const ui = () => useAppStore.getState().ui;
let previous: Theme;
beforeEach(() => {
  previous = ui().theme;
  ui().setTheme('system');
  render(<ThemeSelector />);
});
afterEach(() => {
  cleanup();
  ui().setTheme(previous);
});

test('the theme group offers light, dark and system with the current choice pressed', () => {
  const group = within(screen.getByRole('group', { name: 'Theme' }));
  expect(group.getAllByRole('button')).toHaveLength(3);
  for (const name of ['Light', 'Dark', 'System'])
    expect(group.getByRole('button', { name, pressed: name === 'System' })).toBeDefined();
});

test('choosing dark updates the app and releases the previous selection', () => {
  fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
  expect(ui().theme).toBe('dark');
  expect(screen.getByRole('button', { pressed: true }).textContent).toBe('Dark');
});

test('the selector follows external theme changes and can return to system', () => {
  act(() => ui().setTheme('light'));
  expect(screen.getByRole('button', { pressed: true }).textContent).toBe('Light');
  fireEvent.click(screen.getByRole('button', { name: 'System' }));
  expect(ui().theme).toBe('system');
});
