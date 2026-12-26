/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import { parseAttributeDate } from '@template/shared/attributes';

export const formatDateTimeLocal = (value: unknown): string => {
  const parsed = parseAttributeDate(value);
  if (!parsed) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`;
};
