/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
export type SortDirection = 'asc' | 'desc';

export type OrderByItem = {
  field: string;
  direction: SortDirection;
};

export const ORDER_BY_ITEM_PATTERN = /^\w+(?:\.\w+)*:(asc|desc)$/i;

export const parseOrderByString = (raw: string): OrderByItem | undefined => {
  if (!ORDER_BY_ITEM_PATTERN.test(raw)) return undefined;
  const separatorIndex = raw.lastIndexOf(':');
  const field = raw.slice(0, separatorIndex);
  const direction: SortDirection =
    raw.slice(separatorIndex + 1).toLowerCase() === 'desc' ? 'desc' : 'asc';
  return { field, direction };
};

export const parseOrderByStrings = (raw: readonly string[]): OrderByItem[] => {
  const items: OrderByItem[] = [];
  for (const entry of raw) {
    const parsed = parseOrderByString(entry);
    if (parsed) items.push(parsed);
  }
  return items;
};

export const formatOrderByItem = ({ field, direction }: OrderByItem): string =>
  `${field}:${direction}`;

export const formatOrderByItems = (items: readonly OrderByItem[]): string[] =>
  items.map(formatOrderByItem);
