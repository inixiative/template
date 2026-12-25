/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { uniq } from 'es-toolkit';

export const uniqMap = <Item, Value>(
  items: readonly Item[],
  toValue: (item: Item) => Value,
): Value[] => uniq(items.map((item) => toValue(item)));
