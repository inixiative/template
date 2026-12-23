/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
type ErrorHeading<Problem> =
  | ((problems: Problem[]) => Error)
  | (Problem extends string ? string : never);

const throwIfAny = <Problem>(heading: ErrorHeading<Problem>, problems: Problem[]): void => {
  if (!problems.length) return;
  if (typeof heading === 'function') throw heading(problems);
  throw new Error(`${heading}:\n${problems.join('\n')}`);
};

export function throwCollectedErrors<Problem = string>(
  heading: ErrorHeading<Problem>,
  collect: (errors: Problem[]) => Promise<void>,
): Promise<void>;
export function throwCollectedErrors<Problem = string>(
  heading: ErrorHeading<Problem>,
  collect: (errors: Problem[]) => void,
): void;
export function throwCollectedErrors<Problem = string>(
  heading: ErrorHeading<Problem>,
  collect: (errors: Problem[]) => void | Promise<void>,
): void | Promise<void> {
  const errors: Problem[] = [];
  const collecting = collect(errors);
  if (collecting instanceof Promise) return collecting.then(() => throwIfAny(heading, errors));
  throwIfAny(heading, errors);
}
