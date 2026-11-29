/**
 * @atlas
 * @kind validator
 * @partOf primitive:authz
 * @uses infrastructure:prisma, primitive:authz, primitive:errors
 */
import type { AccessorName } from '@template/db';
import type { Permix } from '@template/permissions/client';
import type { ActionRule } from '@template/permissions/rebac';
import { makeError } from '#/lib/errors';
import { holdsOnRecord } from '#/lib/permissions/holdsOnRecord';

export const validateRecordPermission = async (
  permix: Permix,
  model: AccessorName,
  record: Record<string, unknown>,
  action: ActionRule,
): Promise<void> => {
  if (!(await holdsOnRecord(permix, model, record, action))) {
    throw makeError({ status: 403, message: 'Access denied' });
  }
};
