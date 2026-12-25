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

type ChildDeleteAction =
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

export const cascadesInto = (parentModel: string, childModel: string): boolean => {
  const parentKind = childDeleteAction(parentModel).kind;
  const childKind = childDeleteAction(childModel).kind;
  if (parentKind === 'close' || parentKind === 'leave') return false;
  if (parentKind === 'hardDelete') return childKind === 'hardDelete';
  return childKind !== 'leave';
};
