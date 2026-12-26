/**
 * @atlas
 * @kind constant
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import { defineLocalization } from '@template/shared/localization';

export const searchableSelect = defineLocalization({
  id: 'ui.searchableSelect',
  locales: {
    en: {
      selection: { placeholder: 'Select…' },
      search: {
        label: 'Search options',
        placeholder: 'Search…',
        empty: 'No results found.',
        selected: 'Selected',
        options: 'Options',
      },
    },
  },
});
