/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
const LABEL_COLLATION: Intl.CollatorOptions = { sensitivity: 'base', numeric: true };

export const optionsInAlphabeticalOrder = <T extends { label: string; group?: string }>(
  options: readonly T[],
): T[] =>
  [...options].sort(
    (a, b) =>
      (a.group ?? '').localeCompare(b.group ?? '', undefined, LABEL_COLLATION) ||
      a.label.localeCompare(b.label, undefined, LABEL_COLLATION),
  );
