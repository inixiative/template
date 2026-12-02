/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { loopBindingCandidate } from '@template/ui/lib/email/loopBindingCandidate';
import { loopBindingRejection } from '@template/ui/lib/email/loopBindingRejection';

export const suggestedLoopBindingName = (path: string, enclosing: readonly string[]): string => {
  const candidate = loopBindingCandidate(path.split('.').pop() ?? '');
  return loopBindingRejection(candidate, enclosing) === null ? candidate : '';
};
