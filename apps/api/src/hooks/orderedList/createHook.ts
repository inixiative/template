/**
 * @atlas
 * @kind hook
 * @partOf infrastructure:prisma
 */

import type { Prisma } from '@template/db';
import { DbAction, HookTiming, registerDbHook } from '@template/db';
import { queueCacheClear } from '#/hooks/cache/queueCacheClear';
import { rowsFromArgsData } from '#/hooks/orderedList/utils';
import { applyOrderedListBatchCreate, applyOrderedListCreate } from '#/lib/prisma/orderedList';

const applyOrderedListCreateForRows = async (model: string, rows: Record<string, unknown>[]) => {
  if (rows.length > 1) return applyOrderedListBatchCreate(model, rows);
  if (rows.length === 1) return applyOrderedListCreate(model, rows[0]!);
  return [];
};

export const registerOrderedListCreateHook = () => {
  registerDbHook(
    'orderedList:create',
    '*',
    HookTiming.before,
    [DbAction.create, DbAction.createManyAndReturn],
    async ({ args, model }) => {
      const rows = rowsFromArgsData(args);
      const affected = await applyOrderedListCreateForRows(model, rows);
      await queueCacheClear(model as Prisma.ModelName, affected);
    },
  );
};
