/**
 * @atlas
 * @kind client
 * @partOf infrastructure:prisma
 * @uses none
 */
import { db } from '@template/db/client';
import type { Db } from '@template/db/clientTypes';
import { isAccessorName } from '@template/db/utils/modelNames';

const AND_RETURN_VARIANT_OF_BULK_WRITE = {
  createMany: 'createManyAndReturn',
  updateMany: 'updateManyAndReturn',
} as const;

type BulkWrite = keyof typeof AND_RETURN_VARIANT_OF_BULK_WRITE;

const isBulkWrite = (operation: string | symbol): operation is BulkWrite =>
  typeof operation === 'string' && Object.hasOwn(AND_RETURN_VARIANT_OF_BULK_WRITE, operation);

type Delegate = Record<string | symbol, unknown>;

const delegateRunningBulkWritesAsAndReturn = (delegate: Delegate): Delegate =>
  new Proxy(delegate, {
    get(target, operation) {
      if (isBulkWrite(operation)) {
        const andReturn = target[AND_RETURN_VARIANT_OF_BULK_WRITE[operation]] as (
          args: unknown,
        ) => Promise<unknown[]>;
        return async (args: unknown) => ({ count: (await andReturn.call(target, args)).length });
      }
      const member = Reflect.get(target, operation);
      return typeof member === 'function' ? member.bind(target) : member;
    },
  });

// why: for libraries that call createMany/updateMany, which the plain db refuses (HOOKS.md)
export const dbRunningBulkWritesAsAndReturn: Db = new Proxy(db, {
  get(target, property) {
    const member = Reflect.get(target, property);
    if (typeof property === 'string' && isAccessorName(property))
      return delegateRunningBulkWritesAsAndReturn(member as Delegate);
    return typeof member === 'function' ? member.bind(target) : member;
  },
});
