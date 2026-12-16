/**
 * @atlas
 * @kind query
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import type { Prisma } from '@template/db';
import { publicResourceBindingTypes } from '@template/shared/resourceBinding';
import type { Context } from 'hono';
import { holdsOnRecord } from '#/lib/permissions/holdsOnRecord';
import { pseudoRecordOfSubmodel } from '#/lib/permissions/pseudoRecordOfSubmodel';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import type { AppEnv } from '#/types/appEnv';

export const accessibleResourceBindingsWhere = async (
  c: Context<AppEnv>,
): Promise<Prisma.ResourceBindingWhereInput> => {
  const ownerWhere = submodelOwnerWhere(c) as Prisma.ResourceBindingWhereInput;
  const { submodel, pseudoRecord } = pseudoRecordOfSubmodel(c);
  if (await holdsOnRecord(c.get('permix'), submodel, { id: '', ...pseudoRecord }, 'read')) {
    return ownerWhere;
  }
  return {
    ...ownerWhere,
    bindingType: { in: [...publicResourceBindingTypes] },
  };
};
