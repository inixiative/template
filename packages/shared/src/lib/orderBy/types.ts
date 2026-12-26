/**
 * @atlas
 * @kind type
 * @partOf primitive:shared
 * @uses none
 */
import { PATH_NOTATION_SOURCE } from '@template/shared/utils/isValidPathNotation';

export type SortDirection = 'asc' | 'desc';

export type OrderByItem = {
  field: string;
  direction: SortDirection;
};

export const ORDER_BY_ITEM_PATTERN = new RegExp(`^${PATH_NOTATION_SOURCE}:(asc|desc)$`, 'i');
