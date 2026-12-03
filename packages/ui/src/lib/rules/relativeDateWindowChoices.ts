/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { DateExpr } from '@inixiative/json-rules';

export const RELATIVE_DATE_WINDOW_CHOICES: {
  key: string;
  label: string;
  expression?: DateExpr;
}[] = [
  { key: 'thisYear', label: 'this year', expression: { this: 'year' } },
  { key: 'lastYear', label: 'last year', expression: { last: 'year' } },
  { key: 'last30Days', label: 'in the last 30 days', expression: { ago: { days: 30 } } },
  { key: 'last60Days', label: 'in the last 60 days', expression: { ago: { days: 60 } } },
  { key: 'last90Days', label: 'in the last 90 days', expression: { ago: { days: 90 } } },
  { key: 'last180Days', label: 'in the last 180 days', expression: { ago: { days: 180 } } },
  { key: 'last365Days', label: 'in the last 365 days', expression: { ago: { days: 365 } } },
  { key: 'allTime', label: 'all time' },
];
