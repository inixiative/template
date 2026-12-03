/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
export const isRangeShape = (shape: string | undefined): boolean =>
  shape === 'range' || shape === 'dateRange';
