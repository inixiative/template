/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import {
  type CollectedErrorsHeading,
  throwCollectedErrors,
} from '@template/shared/utils/throwCollectedErrors';

export const throwCollectedErrorsAsync = async <Problem = string>(
  heading: CollectedErrorsHeading<Problem>,
  collect: (errors: Problem[]) => PromiseLike<unknown>,
): Promise<void> => {
  const collected: Problem[] = [];
  await collect(collected);
  throwCollectedErrors<Problem>(heading, (errors) => {
    errors.push(...collected);
  });
};
