/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses primitive:authz
 */

import { pickBy } from 'es-toolkit';
import type { Context } from 'hono';
import { pseudoRecordOfSubmodel } from '#/lib/permissions/pseudoRecordOfSubmodel';
import type { AppEnv } from '#/types/appEnv';

export const submodelOwnerWhere = (c: Context<AppEnv>): Record<string, string> =>
  pickBy(pseudoRecordOfSubmodel(c).pseudoRecord, (value) => typeof value === 'string') as Record<
    string,
    string
  >;
