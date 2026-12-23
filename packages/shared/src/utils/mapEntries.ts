/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
export const mapEntries = <T extends Record<string, unknown>, R>(
  obj: T,
  mapper: (value: T[keyof T], key: keyof T & string) => R,
): R[] =>
  Object.entries(obj).map(([key, value]) => mapper(value as T[keyof T], key as keyof T & string));
