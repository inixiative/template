/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses primitive:authz
 */

import type { AccessorName } from '@template/db';
import { pickBy } from 'es-toolkit';
import type { Context } from 'hono';
import { pseudoRecordOfSubmodel } from '#/lib/permissions/pseudoRecordOfSubmodel';
import type { AppEnv } from '#/types/appEnv';

export const submodelOwnerWhere = (
  c: Context<AppEnv>,
  submodelOverride?: AccessorName,
): Record<string, string> =>
  pickBy(
    pseudoRecordOfSubmodel(c, submodelOverride).pseudoRecord,
    (value) => typeof value === 'string',
  ) as Record<string, string>;
