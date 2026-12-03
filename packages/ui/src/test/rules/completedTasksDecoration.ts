/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import type { Decoration } from '@inixiative/rules-builder';

export const COMPLETED_TASKS_DECORATION: Decoration = {
  facets: [
    {
      path: 'tasks',
      label: 'Completed tasks',
      where: { field: 'completed', operator: 'equals', value: true },
      selectors: [{ field: 'name', label: 'Task', anyLabel: 'Any task' }],
    },
  ],
};
