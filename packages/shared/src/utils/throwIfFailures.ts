/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { failureOf } from '@template/shared/utils/failureOf';

export const throwIfFailures = (context: string, errors: unknown[]): void => {
  const failure = failureOf(context, errors);
  if (failure) throw failure;
};
