/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
export const exactHttpOrigin = (value: string): string | null => {
  const parsed = URL.parse(value);
  return parsed && ['http:', 'https:'].includes(parsed.protocol) ? parsed.origin : null;
};
