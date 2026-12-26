/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses primitive:shared
 */

import { Icon } from '@iconify/react';
import { makeMessageFormatter } from '@template/shared/localization';
import { Button } from '@template/ui/components/primitives/Button';
import { pagination } from '@template/ui/components/primitives/Pagination.localization';
import { useLocalization } from '@template/ui/hooks/useLocalization';
import { cn } from '@template/ui/lib/utils';
import { useMemo } from 'react';

export type PaginationProps = {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  totalRecords?: number;
  pageSize?: number;
  pageSizeOptions?: number[];
  onPageSizeChange?: (pageSize: number) => void;
  className?: string;
};

export function buildPageRange(
  currentPage: number,
  totalPages: number,
  siblings = 1,
): (number | '...')[] {
  if (totalPages <= 1) return [];

  const pages: (number | '...')[] = [];
  const rangeStart = Math.max(2, currentPage - siblings);
  const rangeEnd = Math.min(totalPages - 1, currentPage + siblings);

  // Always include page 1
  pages.push(1);

  // Ellipsis after page 1 if gap is more than one page
  if (rangeStart > 3) {
    pages.push('...');
  } else if (rangeStart === 3) {
    pages.push(2);
  }

  // Middle range
  for (let i = rangeStart; i <= rangeEnd; i++) {
    pages.push(i);
  }

  // Ellipsis before last page if gap is more than one page
  if (rangeEnd < totalPages - 2) {
    pages.push('...');
  } else if (rangeEnd === totalPages - 2) {
    pages.push(totalPages - 1);
  }

  // Always include last page (if > 1)
  if (totalPages > 1) {
    pages.push(totalPages);
  }

  return pages;
}

export const Pagination = ({
  currentPage,
  totalPages,
  onPageChange,
  totalRecords,
  pageSize,
  pageSizeOptions = [10, 20, 50, 100],
  onPageSizeChange,
  className,
}: PaginationProps) => {
  const copy = useLocalization(pagination);
  const formatPageLabel = useMemo(() => makeMessageFormatter(copy.page.number), [copy.page.number]);
  const formatRange = useMemo(() => makeMessageFormatter(copy.range), [copy.range]);
  const showPageSizeSelector = onPageSizeChange && pageSize;

  if (totalPages <= 1 && !totalRecords && !showPageSizeSelector) return null;

  const recordRange =
    totalRecords != null && pageSize != null && (currentPage - 1) * pageSize < totalRecords
      ? {
          from: (currentPage - 1) * pageSize + 1,
          to: Math.min(currentPage * pageSize, totalRecords),
          total: totalRecords,
        }
      : null;

  const pages = buildPageRange(currentPage, totalPages);

  return (
    <div className={cn('flex items-center justify-between gap-4 text-sm', className)}>
      {/* Left: record count + page size selector */}
      <div className="flex items-center gap-4 text-muted-foreground">
        {totalRecords === 0 && <span>{copy.empty}</span>}
        {recordRange && <span>{formatRange(recordRange)}</span>}
        {showPageSizeSelector && (
          <div className="flex items-center gap-2">
            <span>{copy.rows.label}</span>
            <select
              aria-label={copy.rows.accessibleName}
              className={cn(
                'h-8 rounded-md border border-input bg-background px-2 text-sm',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              )}
              value={String(pageSize)}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={String(size)}>
                  {size}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Right: page navigation */}
      {totalPages > 1 && (
        <div className="flex items-center gap-1">
          {/* First page */}
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => onPageChange(1)}
            disabled={currentPage === 1}
            aria-label={copy.page.first}
          >
            <Icon icon="lucide:chevrons-left" className="h-4 w-4" />
          </Button>

          {/* Previous page */}
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage === 1}
            aria-label={copy.page.previous}
          >
            <Icon icon="lucide:chevron-left" className="h-4 w-4" />
          </Button>

          {/* Page numbers */}
          {pages.map((page, i) =>
            page === '...' ? (
              // biome-ignore lint/suspicious/noArrayIndexKey: ellipses have no identity beyond their slot in the rendered list.
              <span key={`ellipsis-${i}`} className="px-1 text-muted-foreground">
                …
              </span>
            ) : (
              <Button
                key={page}
                variant={page === currentPage ? 'default' : 'outline'}
                size="icon"
                className="h-8 w-8"
                onClick={() => onPageChange(page)}
                aria-label={formatPageLabel({ page })}
                aria-current={page === currentPage ? 'page' : undefined}
              >
                {page}
              </Button>
            ),
          )}

          {/* Next page */}
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage >= totalPages}
            aria-label={copy.page.next}
          >
            <Icon icon="lucide:chevron-right" className="h-4 w-4" />
          </Button>

          {/* Last page */}
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => onPageChange(totalPages)}
            disabled={currentPage >= totalPages}
            aria-label={copy.page.last}
          >
            <Icon icon="lucide:chevrons-right" className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
};
