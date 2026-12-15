/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
export const isGuardFallbackText = (text: string): boolean =>
  text !== '' && text === text.trim() && !/[{}<>&]/.test(text);
