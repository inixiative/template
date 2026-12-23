/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
export const everyValue = <T extends Record<string, unknown>>(
  obj: T,
  predicate: (value: T[keyof T], key: keyof T & string) => boolean,
): boolean =>
  Object.entries(obj).every(([key, value]) =>
    predicate(value as T[keyof T], key as keyof T & string),
  );
