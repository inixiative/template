/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
export const canonicalLocale = (tag: string) => {
  try {
    return new Intl.Locale(tag).baseName;
  } catch {
    return undefined;
  }
};
