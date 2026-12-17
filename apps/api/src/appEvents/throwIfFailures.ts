/**
 * @atlas
 * @kind utils
 * @partOf primitive:appEvents
 * @uses none
 */
export const throwIfFailures = (errors: unknown[]): void => {
  if (errors.length === 0) return;

  if (errors.length === 1) {
    const error = errors[0];
    throw error instanceof Error ? error : new Error(String(error));
  }

  throw new AggregateError(errors, `${errors.length} app event channel failures`);
};
