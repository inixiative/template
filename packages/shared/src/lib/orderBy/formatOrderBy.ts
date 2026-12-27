/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import type { OrderByItem } from '@template/shared/orderBy/types';

export const formatOrderByItem = ({ field, direction }: OrderByItem): string =>
  `${field}:${direction}`;

export const formatOrderByItems = (items: readonly OrderByItem[]): string[] =>
  items.map(formatOrderByItem);
