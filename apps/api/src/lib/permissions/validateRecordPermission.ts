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
import { holdsOnRecords } from '#/lib/permissions/holdsOnRecord';

export const validateRecordsPermission = async (
  permix: Permix,
  model: AccessorName,
  records: readonly Record<string, unknown>[],
  action: ActionRule,
): Promise<void> => {
  if (!(await holdsOnRecords(permix, model, records, action))) {
    throw makeError({ status: 403, message: 'Access denied' });
  }
};

export const validateRecordPermission = (
  permix: Permix,
  model: AccessorName,
  record: Record<string, unknown>,
  action: ActionRule,
): Promise<void> => validateRecordsPermission(permix, model, [record], action);
