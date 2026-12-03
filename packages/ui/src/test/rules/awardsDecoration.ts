/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import type { Decoration } from '@inixiative/rules-builder';

export const AWARDS_DECORATION: Decoration = {
  facets: [
    {
      path: 'awards',
      label: 'Awards',
      selectors: [{ field: 'award.title', label: 'Award', anyLabel: 'Any award' }],
    },
  ],
};
