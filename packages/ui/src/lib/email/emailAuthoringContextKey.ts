/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EmailAuthoringContext } from '@template/ui/lib/email/emailAuthoringContext';

export const emailAuthoringContextKey = (context: EmailAuthoringContext): readonly string[] => {
  if (context.type === 'space') return ['space', context.space?.id ?? ''];
  if (context.type === 'organization') return ['organization', context.organization?.id ?? ''];
  return [context.type];
};
