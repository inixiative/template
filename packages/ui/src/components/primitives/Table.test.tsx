import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { Table } from '@template/ui/components/primitives/Table';
import { act, cleanup, render } from '@testing-library/react';

const realIntersectionObserver = globalThis.IntersectionObserver;

describe('Table infinite scroll', () => {
  beforeEach(() => {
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
    const onLoadMore = mock(() => {});
    const table = (rowCount: number, isLoading: boolean) => (
      <Table
        columns={[{ key: 'id', label: 'Id' }]}
        data={Array.from({ length: rowCount }, (_, index) => ({ id: String(index) }))}
        keyExtractor={(row) => row.id}
        infiniteScroll={{ onLoadMore, hasMore: true, isLoading }}
      />
    );

    const { rerender } = render(table(2, false));
    await act(async () => {});
    expect(onLoadMore).toHaveBeenCalledTimes(1);

    await act(async () => rerender(table(2, true)));
    await act(async () => rerender(table(4, false)));
    expect(onLoadMore).toHaveBeenCalledTimes(2);

    await act(async () => rerender(table(4, true)));
    await act(async () => rerender(table(4, false)));
    expect(onLoadMore).toHaveBeenCalledTimes(2);
  });
});
