import { afterEach, describe, expect, it, mock } from 'bun:test';
import { Pagination } from '@template/ui/components/primitives/Pagination';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

describe('Pagination', () => {
  afterEach(cleanup);

  const PAGE_SIZE = 20;
  const renderPage = (currentPage: number, totalRecords: number, pageSize = PAGE_SIZE) => {
    const onPageChange = mock((_page: number) => {});
    const onPageSizeChange = mock((_pageSize: number) => {});
    render(
      <Pagination
        currentPage={currentPage}
        totalPages={Math.max(1, Math.ceil(totalRecords / pageSize))}
        onPageChange={onPageChange}
        totalRecords={totalRecords}
        pageSize={pageSize}
        pageSizeOptions={[PAGE_SIZE, 50]}
        onPageSizeChange={onPageSizeChange}
      />,
    );
    return { onPageChange, onPageSizeChange };
  };

  it('shows an empty message when only the page size control remains', () => {
    renderPage(1, 0);
    expect(screen.getByText('No results')).toBeDefined();
    expect(screen.getByRole('combobox', { name: 'Rows per page' })).toBeDefined();
  });

  it('groups counts and keeps the last page label accessible', () => {
    renderPage(101, 12345, 10);
    expect(screen.getByText('Showing 1,001–1,010 of 12,345')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Page 1,235' })).toBeDefined();
  });

  it.each([
    [1, 20, 'Showing 1–20 of 156'],
    [3, 20, 'Showing 41–60 of 156'],
    [8, 20, 'Showing 141–156 of 156'],
    [2, 5, 'Showing 6–10 of 156'],
  ])('page %i at size %i displays "%s"', (page, pageSize, label) => {
    renderPage(page, 156, pageSize);
    expect(screen.getByText(label)).toBeDefined();
  });

  it.each([
    ['First page', 1],
    ['Previous page', 3],
    ['Page 5', 5],
    ['Next page', 5],
    ['Last page', 8],
  ])('%s from page 4 of 8 goes to page %i', (label, target) => {
    const { onPageChange } = renderPage(4, 156);
    fireEvent.click(screen.getByLabelText(label));
    expect(onPageChange.mock.calls).toEqual([[target]]);
  });

  it('choosing a page size reports it as a number', () => {
    const { onPageSizeChange } = renderPage(1, 156);
    fireEvent.change(screen.getByLabelText('Rows per page'), { target: { value: '50' } });
    expect(onPageSizeChange.mock.calls).toEqual([[50]]);
  });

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
