/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:store, primitive:authz
 */
import type { AccessorName } from '@template/db';
import { polymorphicAxis, polymorphicPartyKey } from '@template/db/registries/falsePolymorphism';
import { toModelName } from '@template/db/utils/modelNames';
import { pseudoRecord } from '@template/db/utils/pseudoRecord';
import {
  authenticatedContextToOwnerColumns,
  type OwnerColumns,
  type OwnerModel,
} from '@template/ui/lib/authenticatedContextToOwner';
import { hydrateAndCheckPermission } from '@template/ui/lib/hydrateAndCheckPermission';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { useCallback, useMemo } from 'react';

export const usePermissions = (
  model: AccessorName,
  record?: OwnerColumns<string> | null,
  ownerModel?: OwnerModel,
) => {
  const auth = useAppStore((state) => state.auth);
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const permissions = useAppStore((state) => state.permissions);
  const authUserId = auth.user?.id ?? null;

  const ownerAxis = useMemo(() => polymorphicAxis(toModelName(model), 'ownerModel'), [model]);

  const owner = useMemo(
    () => authenticatedContextToOwnerColumns(context, authUserId, ownerModel),
    [context, authUserId, ownerModel],
  );

  const ownerKey = useMemo(() => {
    const key = polymorphicPartyKey(ownerAxis, owner);
    if (!key) throw new Error(`Missing ownerKey for ${model}`);
    return key;
  }, [model, ownerAxis, owner]);

  const canCreate = hydrateAndCheckPermission(
    permissions,
    model,
    pseudoRecord(model, owner),
    'create',
    auth,
    context,
  );

  const isOwnedRecord = useCallback(
    (row: OwnerColumns<string>) => polymorphicPartyKey(ownerAxis, row) === ownerKey,
    [ownerAxis, ownerKey],
  );

  const canManageRecord = useCallback(
    (row: OwnerColumns<string>) =>
      isOwnedRecord(row) &&
      hydrateAndCheckPermission(permissions, model, row, 'manage', auth, context),
    [model, isOwnedRecord, auth, context, permissions],
  );

  const isOwned = record ? isOwnedRecord(record) : false;
  const canManage = record ? canManageRecord(record) : false;

  return {
    context,
    owner,
    ownerKey,
    canCreate,
    isOwned,
    canManage,
    isOwnedRecord,
    canManageRecord,
  };
};

export type ModelPermissions = ReturnType<typeof usePermissions>;
