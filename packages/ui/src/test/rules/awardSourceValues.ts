/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import type { SourceValues } from '@inixiative/rules-builder';

export const AWARD_SOURCE_VALUES: SourceValues[] = [
  {
    path: 'Member.awards.award',
    mapName: 'demo',
    model: 'Award',
    field: 'title',
    options: [{ value: 'Gold Star' }, { value: 'Top Reviewer' }],
  },
];
