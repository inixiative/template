import { afterEach, describe, expect, it } from 'bun:test';
import { Pagination } from '@template/ui/components/primitives/Pagination';
import { cleanup, render, screen } from '@testing-library/react';

describe('Pagination', () => {
  afterEach(cleanup);

  const PAGE_SIZE = 20;
  const renderPage = (currentPage: number, totalRecords: number) =>
    render(
      <Pagination
        currentPage={currentPage}
        totalPages={Math.max(1, Math.ceil(totalRecords / PAGE_SIZE))}
        onPageChange={() => {}}
        totalRecords={totalRecords}
        pageSize={PAGE_SIZE}
        pageSizeOptions={[PAGE_SIZE]}
        onPageSizeChange={() => {}}
      />,
    );

  it.each([
    ['no records exist', 1, 0],
    ['the page is past the last one', 3, 20],
  ])('shows no record range when %s', (_, page, totalRecords) => {
    renderPage(page, totalRecords);
    expect(screen.queryByText(/^Showing/)).toBeNull();
  });

  it.each([2, 5])('has no next page on page %i of 2', (page) => {
    renderPage(page, 40);
    expect(screen.getByLabelText<HTMLButtonElement>('Next page').disabled).toBe(true);
    expect(screen.getByLabelText<HTMLButtonElement>('Previous page').disabled).toBe(false);
  });
});
