/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { hasDeletedAt, isHardDeletedOnTombstone } from '@template/db';
import {
  CLOSE_ON_PARENT_DELETE,
  type CloseOnParentDeleteRule,
} from '#/hooks/softDeleteCascade/closeOnParentDelete';

export type ChildDeleteAction =
  | { kind: 'close'; rule: CloseOnParentDeleteRule }
  | { kind: 'hardDelete' }
  | { kind: 'tombstone' }
  | { kind: 'leave' };

export const childDeleteAction = (model: string): ChildDeleteAction => {
  const closeRule = CLOSE_ON_PARENT_DELETE[model];
  if (closeRule) return { kind: 'close', rule: closeRule };
  if (isHardDeletedOnTombstone(model)) return { kind: 'hardDelete' };
  if (hasDeletedAt(model)) return { kind: 'tombstone' };
  return { kind: 'leave' };
};
