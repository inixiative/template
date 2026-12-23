import { afterEach, describe, expect, it } from 'bun:test';
import { useApplySpaceThemeCssVariables } from '@template/ui/hooks/useApplySpaceThemeCssVariables';
import type { SpaceTheme } from '@template/ui/types';
import { cleanup, renderHook } from '@testing-library/react';

const { style } = document.documentElement;
const cssVariable = (key: string) => style.getPropertyValue(`--space-${key}`);

const applyTheme = (initialTheme: SpaceTheme) => {
  const { rerender } = renderHook(({ theme }) => useApplySpaceThemeCssVariables(theme), {
    initialProps: { theme: initialTheme },
  });
  return (theme: SpaceTheme) => rerender({ theme });
};

describe('useApplySpaceThemeCssVariables', () => {
  afterEach(() => {
    cleanup();
    style.cssText = '';
  });

  it('sets a variable for each non-empty key, with image keys wrapped in url()', () => {
    applyTheme({ primary: '262 80% 46%', secondary: '', logo: 'https://example.com/logo.png' });

    expect(cssVariable('primary')).toBe('262 80% 46%');
    expect(cssVariable('secondary')).toBe('');
    expect(cssVariable('logo')).toBe('url(https://example.com/logo.png)');
  });

  it('clears the variables of the previous theme when it changes and when it becomes null', () => {
    const changeTheme = applyTheme({ primary: '262 80% 46%', secondary: '142 76% 46%' });

    changeTheme({ primary: '199 89% 48%' });
    expect(cssVariable('primary')).toBe('199 89% 48%');
    expect(cssVariable('secondary')).toBe('');

    changeTheme(null);
    expect(cssVariable('primary')).toBe('');
  });
});
