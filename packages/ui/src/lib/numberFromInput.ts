/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
export const numberFromInput = (input: HTMLInputElement): number | undefined =>
  Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : undefined;
