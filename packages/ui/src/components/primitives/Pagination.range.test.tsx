/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import { afterEach, expect, mock, test } from 'bun:test';
import { Pagination } from '@template/ui/components/primitives/Pagination';
import { cleanup, render, screen } from '@testing-library/react';

afterEach(cleanup);

for (const [currentPage, pageSize, totalPages, label] of [
  [1, 20, 8, 'Showing 1–20 of 156'],
  [3, 20, 8, 'Showing 41–60 of 156'],
  [8, 20, 8, 'Showing 141–156 of 156'],
  [2, 5, 32, 'Showing 6–10 of 156'],
] as const) {
  test(`page ${currentPage} at size ${pageSize} displays "${label}"`, () => {
    render(
      <Pagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalRecords={156}
        pageSize={pageSize}
        onPageChange={mock()}
      />,
    );
    expect(screen.getByText(label)).toBeDefined();
  });
}
