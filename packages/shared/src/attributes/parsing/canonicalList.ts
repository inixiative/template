/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import type { AttributeListItem } from '@template/shared/attributes/typing/valueTypes';
import { uniq } from 'es-toolkit';

/** A list as it is stored, deduplicated and sorted, so two with the same items are equal. */
export const canonicalList = <T extends AttributeListItem>(values: readonly T[]): T[] =>
  uniq(values).sort((left, right) => Number(left > right) - Number(left < right));
