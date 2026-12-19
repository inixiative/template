/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
export const throwIfFailures = (context: string, errors: unknown[]): void => {
  if (!errors.length) return;
  if (errors.length === 1) throw errors[0];
  throw new AggregateError(errors, `${context}: ${errors.length} failures`);
};
