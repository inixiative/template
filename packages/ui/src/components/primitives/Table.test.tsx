import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { Table } from '@template/ui/components/primitives/Table';
import { act, cleanup, render } from '@testing-library/react';

const realIntersectionObserver = globalThis.IntersectionObserver;

describe('Table infinite scroll', () => {
  const onLoadMore = mock(() => {});
  const table = (rowCount: number, { isLoading = false, hasMore = true } = {}) => (
    <Table
      columns={[{ key: 'id', label: 'Id' }]}
      data={Array.from({ length: rowCount }, (_, index) => ({ id: String(index) }))}
      keyExtractor={(row) => row.id}
      infiniteScroll={{ onLoadMore, hasMore, isLoading }}
    />
  );

  beforeEach(() => {
    onLoadMore.mockClear();
    globalThis.IntersectionObserver = class {
      constructor(private callback: IntersectionObserverCallback) {}
      observe = () =>
        queueMicrotask(() =>
          this.callback(
            [{ isIntersecting: true }] as IntersectionObserverEntry[],
            this as unknown as IntersectionObserver,
          ),
        );
      unobserve = () => {};
      disconnect = () => {};
    } as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    cleanup();
    globalThis.IntersectionObserver = realIntersectionObserver;
  });

  it('keeps loading while the end of the list stays in view, but not after a load that added nothing', async () => {
    const { rerender } = render(table(2));
    await act(async () => {});
    expect(onLoadMore).toHaveBeenCalledTimes(1);

    await act(async () => rerender(table(2, { isLoading: true })));
    await act(async () => rerender(table(4)));
    expect(onLoadMore).toHaveBeenCalledTimes(2);

    await act(async () => rerender(table(4, { isLoading: true })));
    await act(async () => rerender(table(4)));
    expect(onLoadMore).toHaveBeenCalledTimes(2);
  });

  it('loads again when a finished list turns out to have more', async () => {
    const { rerender } = render(table(4, { hasMore: false }));
    await act(async () => {});
    expect(onLoadMore).not.toHaveBeenCalled();

    await act(async () => rerender(table(4)));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });
});
