/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
export const failureOf = (context: string, errors: unknown[]): Error | undefined => {
  if (errors.length === 0) return undefined;

  if (errors.length === 1) {
    const error = errors[0];
    return error instanceof Error ? error : new Error(`${context}: ${String(error)}`);
  }

  return new AggregateError(errors, `${context}: ${errors.length} failures`);
};
