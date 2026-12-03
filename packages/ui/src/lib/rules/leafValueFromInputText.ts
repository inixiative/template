/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
// why: BigInt and Decimal kinds stay strings; Number() would lose their precision
const isJavaScriptNumberKind = (kind?: string): boolean => kind === 'Int' || kind === 'Float';

export const leafValueFromInputText = (kind: string | undefined, raw: string): unknown => {
  if (raw === '') return undefined;
  return isJavaScriptNumberKind(kind) ? Number(raw) : raw;
};
