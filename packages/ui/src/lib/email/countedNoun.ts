/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
export const countedNoun = (count: number, noun: string): string =>
  `${count} ${noun}${count === 1 ? '' : 's'}`;
