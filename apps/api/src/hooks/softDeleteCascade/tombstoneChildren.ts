/**
 * @atlas
 * @kind service
 * @partOf infrastructure:prisma
 * @uses none
 */
import { db, isHardDeletedOnTombstone } from '@template/db';
import { childDeleteAction } from '#/hooks/softDeleteCascade/childDeleteAction';
import { childRelations } from '#/hooks/softDeleteCascade/childRelations';
import {
  CLOSE_ON_PARENT_DELETE,
  closeChildren,
} from '#/hooks/softDeleteCascade/closeOnParentDelete';
import { type CascadeRow, fkWhere } from '#/hooks/softDeleteCascade/fkWhere';

// Depth-first: deleteMany is not one of the hook's actions, so a hard delete does not re-enter the
// cascade and everything below it would fall to raw FK behavior.
const hardDelete = async (model: string, where: Record<string, unknown>) => {
  const doomed = (await db.delegate(model).findMany({ where, select: { id: true } })) as {
    id: string;
  }[];
  if (doomed.length) {
    const ids = doomed.map((row) => row.id);
    for (const child of childRelations(model)) {
      if (!isHardDeletedOnTombstone(child.model)) continue;
      const [from] = child.fromFields;
      if (child.fromFields.length === 1 && from)
        await hardDelete(child.model, { ...child.arm, [from]: { in: ids } });
    }
  }
  await db.delegate(model).deleteMany({ where });
};

// Every parent in `rows` shares one deletedAt timestamp; each child table is walked once for the batch.
export const tombstoneChildren = async (model: string, rows: CascadeRow[], deletedAt: unknown) => {
  for (const child of childRelations(model)) {
    const where = fkWhere(child, rows);
    if (!where) continue;
    switch (childDeleteAction(child.model)) {
      case 'close': {
        const rule = CLOSE_ON_PARENT_DELETE[child.model];
        if (rule) await closeChildren(child.model, where, rule);
        break;
      }
      case 'hardDelete':
        await hardDelete(child.model, where);
        break;
      case 'tombstone':
        await db.delegate(child.model).updateManyAndReturn({
          where: { ...where, deletedAt: null },
          data: { deletedAt },
        });
        break;
      case 'leave':
        break;
    }
  }
};
