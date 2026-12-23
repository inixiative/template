import type { Prisma } from '@template/db';
import {
  DbAction,
  type HookOptions,
  HookTiming,
  orderedListRegistry,
  registerDbHook,
} from '@template/db';
import { castArray } from '@template/shared/utils/castArray';
import { queueCacheClear } from '#/hooks/cache/queueCacheClear';
import { applyOrderedListHardDelete } from '#/lib/prisma/orderedList';

export const registerOrderedListDeleteHook = () => {
  registerDbHook(
    'orderedList:delete',
    Object.keys(orderedListRegistry),
    HookTiming.after,
    [DbAction.delete, DbAction.deleteMany],
    async (options) => {
      const { previous, model } = options as HookOptions;
      if (!previous) return;
      const rows = castArray(previous);
      const affected = await applyOrderedListHardDelete(model, rows as Record<string, unknown>[]);
      await queueCacheClear(model as Prisma.ModelName, affected);
    },
  );
};
