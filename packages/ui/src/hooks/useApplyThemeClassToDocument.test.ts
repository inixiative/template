import { afterEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { useApplyThemeClassToDocument } from '@template/ui/hooks/useApplyThemeClassToDocument';
import type { Theme } from '@template/ui/store/types/ui';
import { cleanup, renderHook } from '@testing-library/react';

const { classList } = document.documentElement;

describe('useApplyThemeClassToDocument', () => {
  afterEach(() => {
    cleanup();
    mock.restore();
    classList.remove('dark');
  });

  it('adds the dark class for dark and removes it for light', () => {
    const { rerender } = renderHook(({ theme }) => useApplyThemeClassToDocument(theme), {
      initialProps: { theme: 'dark' as Theme },
    });
    expect(classList.contains('dark')).toBe(true);

    rerender({ theme: 'light' });
    expect(classList.contains('dark')).toBe(false);
  });

  it.each([true, false])('takes the system preference for system (dark: %p)', (matches) => {
    spyOn(window, 'matchMedia').mockReturnValue({ matches } as MediaQueryList);
    classList.toggle('dark', !matches);

    renderHook(() => useApplyThemeClassToDocument('system'));
    expect(classList.contains('dark')).toBe(matches);
  });
});
