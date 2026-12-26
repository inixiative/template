/**
 * @atlas
 * @kind type
 * @partOf primitive:shared
 * @uses none
 */
export type SortDirection = 'asc' | 'desc';

export type OrderByItem = {
  field: string;
  direction: SortDirection;
};

// why: matches isValidPathNotation (camelCase or Prisma _meta segments; rejects snake_case)
export const ORDER_BY_ITEM_PATTERN = /^_?[a-zA-Z0-9]+(?:\._?[a-zA-Z0-9]+)*:(asc|desc)$/i;
