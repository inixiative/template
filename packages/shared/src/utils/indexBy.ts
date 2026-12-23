/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
export const indexBy = <Item, Key>(
  items: readonly Item[],
  keyOf: (item: Item) => Key,
): Map<Key, Item> => new Map(items.map((item) => [keyOf(item), item]));
