/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { MasterDetailLayout } from '@template/ui/components/layout/MasterDetailLayout';
import { act, cleanup, render, screen } from '@testing-library/react';

type MediaController = {
  setWidth: (widthPx: number) => void;
  spy: ReturnType<typeof spyOn<typeof window, 'matchMedia'>>;
};

const createViewportController = (initialWidthPx: number): MediaController => {
  let widthPx = initialWidthPx;
  const listeners = new Map<string, Set<(event: MediaQueryListEvent) => void>>();

  const matchesQuery = (query: string) => {
    const minMatch = query.match(/min-width:\s*(\d+)px/);
    return minMatch ? widthPx >= Number(minMatch[1]) : false;
  };

  const spy = spyOn(window, 'matchMedia').mockImplementation((query: string) => {
    const set = listeners.get(query) ?? new Set();
    listeners.set(query, set);
    return {
      get matches() {
        return matchesQuery(query);
      },
      media: query,
      onchange: null,
      addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
        set.add(listener);
      },
      removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
        set.delete(listener);
      },
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    } as unknown as MediaQueryList;
  });

  return {
    spy,
    setWidth: (nextWidthPx: number) => {
      widthPx = nextWidthPx;
      for (const [query, set] of listeners) {
        const event = { matches: matchesQuery(query), media: query } as MediaQueryListEvent;
        for (const listener of set) listener(event);
      }
    },
  };
};

describe('MasterDetailLayout', () => {
  let viewport: MediaController | null = null;

  afterEach(() => {
    cleanup();
    viewport?.spy.mockRestore();
    viewport = null;
  });

  it('renders master beside detail with custom masterClassName when above stackBelow', () => {
    viewport = createViewportController(1440);
    render(
      <MasterDetailLayout
        stackBelow="xl"
        masterClassName="w-60"
        master={<nav data-testid="master">Master</nav>}
        detail={<div data-testid="detail">Detail</div>}
      />,
    );

    const masterContainer = screen.getByTestId('master').parentElement;
    expect(masterContainer?.className).toContain('w-60');
    expect(masterContainer?.className).toContain('border-r');
    expect(masterContainer?.className).not.toContain('border-b');
  });

  it('stacks master above detail below stackBelow without remounting master across resizes', () => {
    viewport = createViewportController(900);
    render(
      <MasterDetailLayout
        stackBelow="xl"
        masterClassName="w-60"
        master={<nav data-testid="master">Master</nav>}
        detail={<div data-testid="detail">Detail</div>}
      />,
    );

    const masterNodeBefore = screen.getByTestId('master');
    expect(masterNodeBefore.parentElement?.className).toContain('border-b');
    expect(masterNodeBefore.parentElement?.className).toContain('overflow-x-auto');

    act(() => viewport?.setWidth(1440));

    const masterNodeAfter = screen.getByTestId('master');
    expect(masterNodeAfter).toBe(masterNodeBefore);
    expect(masterNodeAfter.parentElement?.className).toContain('border-r');
    expect(masterNodeAfter.parentElement?.className).toContain('w-60');
  });

  it('does not subscribe to matchMedia when stackBelow is omitted', () => {
    viewport = createViewportController(900);
    render(
      <MasterDetailLayout
        master={<nav data-testid="master">Master</nav>}
        detail={<div data-testid="detail">Detail</div>}
      />,
    );

    expect(viewport.spy).not.toHaveBeenCalled();
    expect(screen.getByTestId('master').parentElement?.className).toContain('w-[30%]');
  });
});
