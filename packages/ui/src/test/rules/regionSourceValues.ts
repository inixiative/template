/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import type { SourceValues } from '@inixiative/rules-builder';

export const REGION_SOURCE_VALUES: SourceValues[] = [
  {
    path: 'Member',
    mapName: 'demo',
    model: 'Member',
    field: 'region',
    options: [{ value: 'North America' }, { value: 'EMEA' }],
  },
];
