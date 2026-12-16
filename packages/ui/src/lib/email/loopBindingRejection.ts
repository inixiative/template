/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { isValidBindingIdentifier, RESERVED_BINDING_NAMES } from '@template/email/render/authoring';

export type LoopBindingRejection = 'empty' | 'malformed' | 'reserved' | 'shadows-enclosing';

export const loopBindingRejection = (
  name: string,
  enclosing: readonly string[],
): LoopBindingRejection | null => {
  if (!name) return 'empty';
  if (!isValidBindingIdentifier(name)) return 'malformed';
  if (RESERVED_BINDING_NAMES.has(name)) return 'reserved';
  if (enclosing.includes(name)) return 'shadows-enclosing';
  return null;
};
