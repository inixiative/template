/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
export type CollectedErrorsHeading<Problem> =
  | ((problems: Problem[]) => Error)
  | ([Problem] extends [string] ? string : never);

export const throwCollectedErrors = <Problem = string>(
  heading: CollectedErrorsHeading<Problem>,
  collect: (errors: Problem[]) => undefined,
): void => {
  const errors: Problem[] = [];
  collect(errors);
  if (!errors.length) return;
  if (typeof heading === 'function') throw heading(errors);
  throw new Error(`${heading}:\n${errors.join('\n')}`);
};
