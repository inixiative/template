/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */

import {
  ORDER_BY_ITEM_PATTERN,
  type OrderByItem,
  type SortDirection,
} from '@template/shared/orderBy/types';
import { compact } from 'es-toolkit';

export const parseOrderByString = (raw: string): OrderByItem | undefined => {
  if (!ORDER_BY_ITEM_PATTERN.test(raw)) return undefined;
  const separatorIndex = raw.lastIndexOf(':');
  const field = raw.slice(0, separatorIndex);
  const direction: SortDirection =
    raw.slice(separatorIndex + 1).toLowerCase() === 'desc' ? 'desc' : 'asc';
  return { field, direction };
};

export const parseOrderByStrings = (raw: readonly string[]): OrderByItem[] =>
  compact(raw.map(parseOrderByString));
