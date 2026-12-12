/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { LoopBindingRejection } from '@template/ui/lib/email/loopBindingRejection';

const MESSAGES: Record<LoopBindingRejection, (name: string) => string> = {
  empty: () => 'A loop needs an as= name for its element.',
  malformed: (name) =>
    `“${name}” must start with a letter and use only lowercase letters, digits and hyphens.`,
  reserved: (name) => `“${name}” is reserved — it would shadow a scope root or a grammar keyword.`,
  'shadows-enclosing': (name) => `“${name}” is already bound by an enclosing loop.`,
};

export const loopBindingRejectionMessage = (
  rejection: LoopBindingRejection,
  name: string,
): string => MESSAGES[rejection](name);
