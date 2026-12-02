/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
export const slotMarkerText = (slotName: string, isDefault: boolean): string =>
  isDefault ? `{{#slot:${slotName}:default}}` : `{{#slot:${slotName}}}`;
