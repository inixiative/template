/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
export const numberFromInputText = (text: string): number | undefined => {
  if (text.trim() === '') return undefined;
  const number = Number(text);
  return Number.isFinite(number) ? number : undefined;
};
