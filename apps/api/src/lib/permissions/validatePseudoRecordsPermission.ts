/**
 * @atlas
 * @kind validator
 * @partOf primitive:authz
 * @uses infrastructure:prisma, primitive:authz
 */
import {
  type AccessorName,
  type AncestorOwnerLookup,
  fetchCachedRecordWithTargetEntitlements,
  injectAncestorOwnerColumns,
  pseudoRecord,
  toAccessor,
  toModelName,
} from '@template/db';
import type { Permix } from '@template/permissions/client';
import type { ActionRule } from '@template/permissions/rebac';
import type { Context } from 'hono';
import { validateRecordsPermission } from '#/lib/permissions/validateRecordPermission';
import type { AppEnv } from '#/types/appEnv';

const cachedAncestorOwnerLookup: AncestorOwnerLookup = (model, id) =>
  fetchCachedRecordWithTargetEntitlements(toAccessor(model), id);

const makeAncestorOwnerLookupForContext = (c: Context<AppEnv>): AncestorOwnerLookup => {
  const loadedOwner = c.get('resource') as Record<string, unknown> | null;
  const loadedOwnerType = c.get('resourceType');
  const loadedOwnerModel = loadedOwnerType ? toModelName(loadedOwnerType) : null;

  return (model, id, column) => {
    if (loadedOwner && model === loadedOwnerModel && loadedOwner.id === id) return loadedOwner;
    return cachedAncestorOwnerLookup(model, id, column);
  };
};

const preparePseudoRecords = async (
  model: AccessorName,
  records: readonly Record<string, unknown>[],
  ownerLookup: AncestorOwnerLookup = cachedAncestorOwnerLookup,
): Promise<Record<string, unknown>[]> => {
  const modelName = toModelName(model);
  const preparedRecords = records.map((record) => pseudoRecord(modelName, record));
  await Promise.all(
    preparedRecords.map((record) => injectAncestorOwnerColumns(modelName, record, ownerLookup)),
  );
  return preparedRecords;
};

export const validatePseudoRecordsPermission = async (
  c: Context<AppEnv>,
  model: AccessorName,
  records: readonly Record<string, unknown>[],
  action: ActionRule,
): Promise<void> => {
  const preparedRecords = await preparePseudoRecords(
    model,
    records,
    makeAncestorOwnerLookupForContext(c),
  );
  await validateRecordsPermission(c.get('permix'), model, preparedRecords, action);
};

export const validatePseudoRecordPermission = async (
  permix: Permix,
  model: AccessorName,
  record: Record<string, unknown>,
  action: ActionRule,
): Promise<void> => {
  const preparedRecords = await preparePseudoRecords(model, [record]);
  await validateRecordsPermission(permix, model, preparedRecords, action);
};
