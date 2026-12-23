/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
type ErrorHeading<Problem> =
  | ((problems: Problem[]) => Error)
  | (Problem extends string ? string : never);

/**
 * Runs `collect` with an empty list to push problems onto, then throws them all as one error.
 * `heading` is the line above the joined problems, or builds the error from them.
 */
export const throwCollectedErrors = async <Problem = string>(
  heading: ErrorHeading<Problem>,
  collect: (errors: Problem[]) => void | Promise<void>,
): Promise<void> => {
  const errors: Problem[] = [];
  await collect(errors);
  if (!errors.length) return;
  if (typeof heading === 'function') throw heading(errors);
  throw new Error(`${heading}:\n${errors.join('\n')}`);
};
