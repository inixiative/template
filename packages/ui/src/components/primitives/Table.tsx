/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import type { OrderByItem } from '@template/shared/utils/orderBy';
import { EmptyState, type EmptyStateProps } from '@template/ui/components/primitives/EmptyState';
import { Pagination, type PaginationProps } from '@template/ui/components/primitives/Pagination';
import { SkeletonSized } from '@template/ui/components/primitives/SkeletonSized';
import { SkeletonText } from '@template/ui/components/primitives/SkeletonText';
import { useInfiniteScrollTrigger } from '@template/ui/hooks/useInfiniteScrollTrigger';
import { cn } from '@template/ui/lib/utils';
import type * as React from 'react';

export type Column<T> = {
  key: string;
  label: React.ReactNode;
  sortKey?: string;
  render?: (item: T) => React.ReactNode;
  skeleton?: React.ReactNode;
};

export type TableSortProps = {
  orderBy: readonly OrderByItem[];
  onToggle: (field: string) => void;
};

export type InfiniteScrollProps = {
  onLoadMore: () => void;
  hasMore: boolean;
  isLoading: boolean;
  rootMargin?: string;
};

const noop = () => {};

const ariaSortFor = (
  direction: OrderByItem['direction'] | undefined,
): React.AriaAttributes['aria-sort'] => {
  if (direction === 'asc') return 'ascending';
  if (direction === 'desc') return 'descending';
  return 'none';
};

const sortIconFor = (direction: OrderByItem['direction'] | undefined): string => {
  if (direction === 'asc') return 'lucide:arrow-up';
  if (direction === 'desc') return 'lucide:arrow-down';
  return 'lucide:arrow-up-down';
};

export type TableProps<T> = {
  columns: Column<T>[];
  data: T[] | undefined;
  keyExtractor: (item: T) => string;
  onRowClick?: (item: T) => void;
  emptyMessage?: string;
  empty?: Omit<EmptyStateProps, 'show' | 'className' | 'title'> & { title?: string };
  show?: boolean | (() => boolean);
  pagination?: PaginationProps;
  sort?: TableSortProps;
  infiniteScroll?: InfiniteScrollProps;
  maxHeight?: number;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
  sectionId?: string;
  className?: string;
  // why: an item spanning several <tr>s; the columns then only head the table, and onRowClick does not apply
  renderItemRows?: (item: T) => React.ReactNode;
  skeletonItemRows?: React.ReactNode;
};

const skeletonItemCount = 5;

const itemBodyClassName = 'group border-b last:border-b-0';

export const Table = <T,>({
  columns,
  data,
  keyExtractor,
  onRowClick,
  emptyMessage,
  empty,
  show = true,
  pagination,
  sort,
  infiniteScroll,
  maxHeight,
  scrollRef,
  sectionId,
  className,
  renderItemRows,
  skeletonItemRows,
}: TableProps<T>) => {
  // Hooks must be called unconditionally, before any early returns.
  const sentinelRef = useInfiniteScrollTrigger({
    onLoadMore: infiniteScroll?.onLoadMore ?? noop,
    hasMore: infiniteScroll?.hasMore ?? false,
    isLoading: infiniteScroll?.isLoading ?? false,
    rootMargin: infiniteScroll?.rootMargin,
  });

  const shouldShow = typeof show === 'function' ? show() : show;
  if (!shouldShow) return null;

  if (data?.length === 0 && !infiniteScroll?.isLoading) {
    return (
      <EmptyState
        {...empty}
        title={empty?.title ?? emptyMessage ?? 'Nothing here yet'}
        className="rounded-xl border border-dashed bg-muted/30"
      />
    );
  }

  const isViewport = maxHeight != null;

  return (
    <div className={cn('space-y-4', className)} data-section={sectionId}>
      <div
        ref={isViewport ? scrollRef : undefined}
        className="border rounded-xl overflow-hidden bg-card"
        style={isViewport ? { maxHeight, overflow: 'auto' } : undefined}
      >
        <table className="w-full" style={isViewport ? { tableLayout: 'fixed' } : undefined}>
          <thead className={cn('bg-muted/60 border-b', isViewport && 'sticky top-0 z-10')}>
            <tr>
              {columns.map((column) => {
                const sortKey = column.sortKey;
                const isSortable = Boolean(sortKey && sort);
                const activeSort = isSortable
                  ? sort?.orderBy.find((entry) => entry.field === sortKey)
                  : undefined;
                return (
                  <th
                    key={column.key}
                    aria-sort={isSortable ? ariaSortFor(activeSort?.direction) : undefined}
                    className="text-left px-4 py-2.5 text-xs font-medium uppercase tracking-wide text-muted-foreground"
                  >
                    {sortKey && sort ? (
                      <button
                        type="button"
                        onClick={() => sort.onToggle(sortKey)}
                        className="inline-flex items-center gap-1 uppercase tracking-wide hover:text-foreground transition-colors cursor-pointer"
                      >
                        <span>{column.label}</span>
                        <Icon
                          icon={sortIconFor(activeSort?.direction)}
                          className={cn(
                            'h-3.5 w-3.5 shrink-0',
                            activeSort ? 'text-foreground' : 'opacity-40',
                          )}
                          aria-hidden="true"
                        />
                      </button>
                    ) : (
                      column.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          {!data &&
            Array.from({ length: skeletonItemCount }, (_, item) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: skeleton items have no identity
              <tbody key={item} className={itemBodyClassName}>
                {skeletonItemRows ?? (
                  <tr>
                    {columns.map((column, cell) => (
                      <td key={column.key} className="px-4 py-3 text-sm">
                        {column.skeleton ?? <SkeletonText widthIndex={cell} />}
                      </td>
                    ))}
                  </tr>
                )}
              </tbody>
            ))}
          {data?.map((item) => (
            <tbody
              key={keyExtractor(item)}
              data-key={keyExtractor(item)}
              className={itemBodyClassName}
            >
              {renderItemRows ? (
                renderItemRows(item)
              ) : (
                <tr
                  className={cn(
                    'transition-colors group-hover:bg-muted/40',
                    onRowClick && 'cursor-pointer',
                  )}
                  onClick={onRowClick ? () => onRowClick(item) : undefined}
                >
                  {columns.map((column) => (
                    <td key={column.key} className="px-4 py-3 text-sm">
                      <SkeletonSized skeleton={column.skeleton}>
                        {column.render
                          ? column.render(item)
                          : ((item as Record<string, unknown>)[column.key] as React.ReactNode)}
                      </SkeletonSized>
                    </td>
                  ))}
                </tr>
              )}
            </tbody>
          ))}
        </table>

        {/* Infinite scroll sentinel + loading indicator */}
        {infiniteScroll && (
          <>
            {infiniteScroll.hasMore && (
              <div key={data?.length} ref={sentinelRef} aria-hidden="true" />
            )}
            {infiniteScroll.isLoading && (
              <div className="flex items-center justify-center py-4 text-muted-foreground">
                <Icon icon="lucide:loader-2" className="h-4 w-4 animate-spin mr-2" />
                <span className="text-sm">Loading more...</span>
              </div>
            )}
          </>
        )}
      </div>

      {pagination && <Pagination {...pagination} />}
    </div>
  );
};
