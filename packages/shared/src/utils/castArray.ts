/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
export const castArray = <T>(value: T | readonly T[]): T[] => {
  if (Array.isArray(value)) return value as T[];
  return [value as T];
};
