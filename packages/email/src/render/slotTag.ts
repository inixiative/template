/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
export const slotTag = (name: string, isDefault: boolean): string =>
  `slot:${name}${isDefault ? ':default' : ''}`;
