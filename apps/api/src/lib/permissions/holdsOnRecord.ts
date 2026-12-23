/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma, primitive:authz
 */
import { type AccessorName, type HydratedRecord, hydrateMany } from '@template/db';
import type { Permix } from '@template/permissions/client';
import { type ActionRule, check } from '@template/permissions/rebac';

export const holdsOnRecords = async (
  permix: Permix,
  model: AccessorName,
  records: readonly Record<string, unknown>[],
  action: ActionRule,
): Promise<boolean> => {
  const hydrated = await hydrateMany(model, records as HydratedRecord[]);
  return hydrated.every((record) => check(permix, model, record, action));
};

export const holdsOnRecord = (
  permix: Permix,
  model: AccessorName,
  record: Record<string, unknown>,
  action: ActionRule,
): Promise<boolean> => holdsOnRecords(permix, model, [record], action);
