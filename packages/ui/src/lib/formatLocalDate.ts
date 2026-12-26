/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
export const formatLocalDate = (timestamp: string | Date) =>
  new Date(timestamp).toLocaleDateString();
