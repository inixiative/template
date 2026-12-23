import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { useInfiniteScrollTrigger } from '@template/ui/hooks/useInfiniteScrollTrigger';
import { cleanup, renderHook } from '@testing-library/react';

const realIntersectionObserver = globalThis.IntersectionObserver;

describe('useInfiniteScrollTrigger', () => {
  let observed: Set<Element>;
  let report: (isIntersecting: boolean) => void;

  beforeEach(() => {
    observed = new Set();
    globalThis.IntersectionObserver = class {
      constructor(callback: IntersectionObserverCallback) {
        report = (isIntersecting) =>
          callback(
            [{ isIntersecting }] as IntersectionObserverEntry[],
            this as unknown as IntersectionObserver,
          );
      }
      observe = (element: Element) => observed.add(element);
      unobserve = (element: Element) => observed.delete(element);
      disconnect = () => observed.clear();
    } as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    cleanup();
    globalThis.IntersectionObserver = realIntersectionObserver;
  });

  it('loads more only when the sentinel is in view, more exists and no load is running', () => {
    const onLoadMore = mock(() => {});
    const { rerender } = renderHook((props) => useInfiniteScrollTrigger({ onLoadMore, ...props }), {
      initialProps: { hasMore: true, isLoading: false },
    });

    report(false);
    rerender({ hasMore: false, isLoading: false });
    report(true);
    rerender({ hasMore: true, isLoading: true });
    report(true);
    expect(onLoadMore).not.toHaveBeenCalled();

    rerender({ hasMore: true, isLoading: false });
    report(true);
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it('observes the element that currently holds the ref, and nothing after unmount', () => {
    const { result, unmount } = renderHook(() =>
      useInfiniteScrollTrigger({ onLoadMore: () => {}, hasMore: true, isLoading: false }),
    );
    const [first, second] = [document.createElement('div'), document.createElement('div')];

    result.current(first);
    expect(observed.has(first)).toBe(true);

    result.current(second);
    expect(observed.has(first)).toBe(false);
    expect(observed.has(second)).toBe(true);

    unmount();
    expect(observed.size).toBe(0);
  });
});
