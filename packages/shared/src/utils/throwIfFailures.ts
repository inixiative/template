/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
export const throwIfFailures = (context: string, errors: unknown[]): void => {
  if (errors.length === 0) return;

  if (errors.length === 1) {
    const error = errors[0];
    throw error instanceof Error ? error : new Error(`${context}: ${String(error)}`);
  }

  throw new AggregateError(errors, `${context}: ${errors.length} failures`);
};
