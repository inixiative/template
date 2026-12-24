/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
export const mapGroups = <Item, Key, Result>(
  items: readonly Item[],
  keyOf: (item: Item) => Key,
  toResult: (group: Item[], key: Key) => Result,
): Result[] => Array.from(Map.groupBy(items, keyOf), ([key, group]) => toResult(group, key));
