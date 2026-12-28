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
  toAccessor,
  toModelName,
} from '@template/db';
import type { ActionRule } from '@template/permissions/rebac';
import type { Context } from 'hono';
import { validateRecordsPermission } from '#/lib/permissions/validateRecordPermission';
import type { AppEnv } from '#/types/appEnv';

const makeAncestorOwnerLookupForContext = (c: Context<AppEnv>): AncestorOwnerLookup => {
  const loadedOwner = c.get('resource') as Record<string, unknown> | null;
  const loadedOwnerType = c.get('resourceType');
  const loadedOwnerModel = loadedOwnerType ? toModelName(loadedOwnerType) : null;

  return (model, id) => {
    if (loadedOwner && model === loadedOwnerModel && loadedOwner.id === id) return loadedOwner;
    return fetchCachedRecordWithTargetEntitlements(toAccessor(model), id);
  };
};

export const validatePseudoRecordsPermission = async (
  c: Context<AppEnv>,
  model: AccessorName,
  pseudoRecords: readonly Record<string, unknown>[],
  action: ActionRule,
): Promise<void> => {
  const modelName = toModelName(model);
  const ownerLookup = makeAncestorOwnerLookupForContext(c);
  const preparedRecords = pseudoRecords.map((record) => ({ ...record }));
  await Promise.all(
    preparedRecords.map((record) => injectAncestorOwnerColumns(modelName, record, ownerLookup)),
  );
  await validateRecordsPermission(c.get('permix'), model, preparedRecords, action);
};
