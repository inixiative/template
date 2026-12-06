/**
 * @atlas
 * @kind client
 * @partOf infrastructure:prisma
 * @uses none
 */
import { db } from '@template/db/client';
import type { Db } from '@template/db/clientTypes';
import type { RuntimeDelegate } from '@template/db/utils/delegates';
import { isAccessorName } from '@template/db/utils/modelNames';

type CreateManyArgs = Parameters<RuntimeDelegate['createManyAndReturn']>[0];
type UpdateManyArgs = Parameters<RuntimeDelegate['updateManyAndReturn']>[0];

const delegateAcceptingCreateManyAndUpdateMany = (delegate: RuntimeDelegate) =>
  new Proxy(delegate, {
    get: (target, operation) => {
      if (operation === 'createMany')
        return async (args: CreateManyArgs) => ({
          count: (await target.createManyAndReturn(args)).length,
        });
      if (operation === 'updateMany')
        return async (args: UpdateManyArgs) => ({
          count: (await target.updateManyAndReturn(args)).length,
        });
      return Reflect.get(target, operation);
    },
  });

export const dbAcceptingCreateManyAndUpdateMany: Db = new Proxy(db, {
  get: (target, property) =>
    typeof property === 'string' && isAccessorName(property)
      ? delegateAcceptingCreateManyAndUpdateMany(target.delegate(property))
      : Reflect.get(target, property),
});
