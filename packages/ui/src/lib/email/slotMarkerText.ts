/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { slotTag } from '@template/email/render/authoring';

export const slotMarkerText = (slotName: string, isDefault: boolean): string =>
  `{{#${slotTag(slotName, isDefault)}}}`;
