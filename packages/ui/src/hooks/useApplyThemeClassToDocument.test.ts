import { afterEach, beforeEach, expect, test } from 'bun:test';
import { useApplyThemeClassToDocument } from '@template/ui/hooks/useApplyThemeClassToDocument';
import type { Theme } from '@template/ui/store/types/ui';
import { cleanup, renderHook } from '@testing-library/react';

const root = document.documentElement;
const isDark = () => root.classList.contains('dark');
const mount = (initialProps: Theme) => renderHook(useApplyThemeClassToDocument, { initialProps });

let previous: boolean;
beforeEach(() => {
  previous = isDark();
  root.classList.remove('dark');
});
afterEach(() => {
  cleanup();
  root.classList.toggle('dark', previous);
});

test('dark mode adds the dark class', () => {
  mount('dark');
  expect(isDark()).toBe(true);
});

test('switching to light removes the dark class', () => {
  const { rerender } = mount('dark');
  expect(isDark()).toBe(true);
  rerender('light');
  expect(isDark()).toBe(false);
});

test('entering system mode reads the current device preference', () => {
  const { happyDOM } = window as unknown as {
    happyDOM: { settings: { device: { prefersColorScheme: string } } };
  };
  const device = happyDOM.settings.device;
  const saved = device.prefersColorScheme;
  try {
    device.prefersColorScheme = 'dark';
    const { rerender } = mount('system');
    expect(isDark()).toBe(true);
    rerender('dark');
    device.prefersColorScheme = 'light';
    rerender('system');
    expect(isDark()).toBe(false);
  } finally {
    device.prefersColorScheme = saved;
  }
});
