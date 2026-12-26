/**
 * @atlas
 * @kind constant
 * @partOf primitive:ui
 * @uses none
 */
export const pagination = {
  range: ['Showing', 'of'],
  empty: 'No results',
  rows: { label: 'Rows', accessibleName: 'Rows per page' },
  page: {
    first: 'First page',
    previous: 'Previous page',
    number: 'Page',
    next: 'Next page',
    last: 'Last page',
  },
} as const;
