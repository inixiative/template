/**
 * @atlas
 * @kind service
 * @partOf infrastructure:prisma
 * @uses none
 */
import { notDeletedIncludes, notDeletedWhere } from '@template/db/extensions/softDeleteScope';
import { Prisma } from '@template/db/generated/client/client';
import { auditActorContext } from '@template/db/lib/auditActorContext';

const OPS_WITH_WHERE = new Set([
  'findMany',
  'findFirst',
  'findFirstOrThrow',
  'findUnique',
  'findUniqueOrThrow',
  'count',
  'aggregate',
  'groupBy',
  'update',
  'updateManyAndReturn',
  'delete',
  'deleteMany',
  'upsert',
]);

const scopeArgs = (model: string, operation: string, args: unknown): Record<string, unknown> => {
  const next = { ...((args ?? {}) as Record<string, unknown>) };
  if (OPS_WITH_WHERE.has(operation))
    next.where = notDeletedWhere(model, (next.where as Record<string, unknown>) ?? {});
  // Creates have no root where, but their returned relations are reads too.
  for (const key of ['include', 'select'] as const) {
    const tree = next[key];
    if (tree && typeof tree === 'object')
      next[key] = notDeletedIncludes(model, tree as Record<string, unknown>);
  }
  return next;
};

export const softDeleteScopeExtension = () =>
  Prisma.defineExtension({
    name: 'softDeleteScope',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (auditActorContext.isSoftDeleteBypassed()) return query(args);
          return query(scopeArgs(model, operation, args) as typeof args);
        },
      },
    },
  });
