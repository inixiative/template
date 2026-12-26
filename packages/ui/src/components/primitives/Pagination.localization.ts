/**
 * @atlas
 * @kind constant
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import { defineLocalization } from '@template/shared/localization';

export const pagination = defineLocalization({
  id: 'ui.pagination',
  locales: {
    en: {
      range: 'Showing {from, number}–{to, number} of {total, number}',
      empty: 'No results',
      rows: { label: 'Rows', accessibleName: 'Rows per page' },
      page: {
        first: 'First page',
        previous: 'Previous page',
        number: 'Page {page, number}',
        next: 'Next page',
        last: 'Last page',
      },
    },
  },
});
