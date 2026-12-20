/**
 * @atlas
 * @kind handler
 * @partOf primitive:caching
 * @uses infrastructure:prisma
 */
import type { HookOptions } from '@template/db';
import {
  fetchParentRows,
  HookTiming,
  markCacheWritten,
  type Prisma,
  registerDbHook,
} from '@template/db';
import { groupBy } from 'lodash-es';
import { cacheKeysForChange } from '#/hooks/cache/constants/cacheKeysByModel';
import { queueCacheClear } from '#/hooks/cache/queueCacheClear';
import { ALL_MUTATION_ACTIONS, changedPairs } from '#/hooks/shared/hookRows';

const queueParentCacheClear = async (
  model: Prisma.ModelName,
  records: Record<string, unknown>[],
) => {
  const parents = (await fetchParentRows(model, records)).filter((parent) => parent !== null);
  for (const [parentModel, group] of Object.entries(groupBy(parents, 'model')))
    await queueCacheClear(
      parentModel as Prisma.ModelName,
      group.map((parent) => parent.row),
    );
};

export const registerClearCacheHook = () => {
  registerDbHook(
    'clearCache',
    '*',
    HookTiming.after,
    ALL_MUTATION_ACTIONS,
    async (options: HookOptions) => {
      const model = options.model as Prisma.ModelName;
      const pairs = changedPairs(options, { skipNoOp: true });
      const changeKeys = new Set(
        pairs.flatMap((pair) => cacheKeysForChange(model, options.action, pair)),
      );
      if (changeKeys.size > 0) await markCacheWritten([...changeKeys]);
      const records = pairs.flatMap(({ result, previous }) => [
        ...(result ? [result] : []),
        ...(previous ? [previous] : []),
      ]);
      if (records.length === 0) return;

      await queueCacheClear(model, records);
      await queueParentCacheClear(model, records);
    },
  );
};
