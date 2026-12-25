import { afterEach, beforeEach, expect, test } from 'bun:test';
import { useApplySpaceThemeCssVariables } from '@template/ui/hooks/useApplySpaceThemeCssVariables';
import type { SpaceTheme } from '@template/ui/types';
import { cleanup, renderHook } from '@testing-library/react';

const root = document.documentElement;
const value = (key: string) => root.style.getPropertyValue(`--space-${key}`);
const mount = (initialProps: SpaceTheme) =>
  renderHook(useApplySpaceThemeCssVariables, { initialProps });
let previous: string | null;
beforeEach(() => {
  previous = root.getAttribute('style');
  root.removeAttribute('style');
});
afterEach(() => {
  cleanup();
  if (previous === null) root.removeAttribute('style');
  else root.setAttribute('style', previous);
});

test('space colors reach the document', () => {
  mount({ primary: '262 80% 46%', secondary: '142 76% 46%', accent: '38 92% 50%' });
  expect(value('primary')).toBe('262 80% 46%');
  expect(value('secondary')).toBe('142 76% 46%');
  expect(value('accent')).toBe('38 92% 50%');
});

test('logos and favicon are CSS URLs', () => {
  mount({
    logo: 'https://example.com/light.png',
    logoDark: 'https://example.com/dark.png',
    favicon: 'https://example.com/favicon.ico',
  });
  expect(value('logo')).toBe('url(https://example.com/light.png)');
  expect(value('logoDark')).toBe('url(https://example.com/dark.png)');
  expect(value('favicon')).toBe('url(https://example.com/favicon.ico)');
});

test('an omitted color leaves a variable from outside the hook alone', () => {
  root.style.setProperty('--space-secondary', '120 50% 40%');
  mount({ primary: '262 80% 46%' });
  expect(value('secondary')).toBe('120 50% 40%');
  expect(value('tertiary')).toBe('');
});

test('leaving the space clears the variables it supplied', () => {
  const { rerender } = mount({ primary: '262 80% 46%', logo: '/org.svg' });
  expect(value('primary')).toBe('262 80% 46%');
  expect(value('logo')).toBe('url(/org.svg)');
  rerender(null);
  expect(value('primary')).toBe('');
  expect(value('logo')).toBe('');
});

test('switching spaces replaces shared colors and adds new ones', () => {
  const { rerender } = mount({ primary: '262 80% 46%' });
  rerender({ primary: '199 89% 48%', tertiary: '174 72% 56%' });
  expect(value('primary')).toBe('199 89% 48%');
  expect(value('tertiary')).toBe('174 72% 56%');
});

test('switching spaces drops old colors and preserves unrelated properties', () => {
  root.style.setProperty('--space-external', 'keep');
  const { rerender } = mount({ primary: '262 80% 46%', secondary: '142 76% 46%' });
  expect(value('secondary')).toBe('142 76% 46%');
  rerender({ primary: '199 89% 48%' });
  expect(value('secondary')).toBe('');
  expect(value('external')).toBe('keep');
});

test('primary shades and foreground remain distinct', () => {
  mount({
    primary1: '262 80% 90%',
    primary2: '262 80% 70%',
    primary3: '262 80% 50%',
    primary4: '262 80% 30%',
    primaryForeground: '0 0% 100%',
  });
  expect(value('primary1')).toBe('262 80% 90%');
  expect(value('primary2')).toBe('262 80% 70%');
  expect(value('primary3')).toBe('262 80% 50%');
  expect(value('primary4')).toBe('262 80% 30%');
  expect(value('primaryForeground')).toBe('0 0% 100%');
});
