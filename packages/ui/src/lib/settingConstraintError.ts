/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import { AttributeValidationError, validateAttributeValue } from '@template/shared/attributes';
import type { AssembledSettingItem } from '@template/shared/settings';

export const settingConstraintError = (
  item: AssembledSettingItem,
  value: unknown,
): string | null => {
  if (value === null || value === undefined) return null;
  try {
    validateAttributeValue(item.valueType, value, item);
    return null;
  } catch (error) {
    if (!(error instanceof AttributeValidationError)) throw error;
    return error.issues.map((issue) => issue.message).join('; ');
  }
};
