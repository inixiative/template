/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { isEmptyObject } from 'es-toolkit';

export const undefinedIfEmpty = <Value extends object>(
  value: Value | null | undefined,
): Value | undefined => (value && !isEmptyObject(value) ? value : undefined);
