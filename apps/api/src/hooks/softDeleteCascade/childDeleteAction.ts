/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { hasDeletedAt, isHardDeletedOnTombstone } from '@template/db';
import { isClosedOnParentDelete } from '#/hooks/softDeleteCascade/closeOnParentDelete';

export type ChildDeleteAction = 'close' | 'hardDelete' | 'tombstone' | 'leave';

export const childDeleteAction = (model: string): ChildDeleteAction => {
  if (isClosedOnParentDelete(model)) return 'close';
  if (isHardDeletedOnTombstone(model)) return 'hardDelete';
  if (hasDeletedAt(model)) return 'tombstone';
  return 'leave';
};
