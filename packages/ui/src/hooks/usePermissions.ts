/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:store, primitive:authz
 */
import type { AccessorName } from '@template/db';
import { hydrateOwnedRecordForPermissions } from '@template/ui/lib/hydrateRecordForPermissions';
import type { MyMembershipOwnership } from '@template/ui/lib/myMembership';
import {
  isOwnedBy,
  type OwnedRecordKeys,
  ownerForTenantContext,
  tenantOwnerScopeKey,
} from '@template/ui/lib/tenantOwner';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { useCallback, useMemo } from 'react';

export const usePermissions = (
  model: AccessorName,
  record?: OwnedRecordKeys | null,
  ownership?: MyMembershipOwnership,
) => {
  const auth = useAppStore((state) => state.auth);
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const permissions = useAppStore((state) => state.permissions);
  const authUserId = auth.user?.id ?? null;
  const ownedByMyMembership = ownership?.ownedByMyMembership;

  const owner = useMemo(
    () =>
      ownerForTenantContext(
        context,
        authUserId,
        ownedByMyMembership ? { ownedByMyMembership: true } : undefined,
      ),
    [context, authUserId, ownedByMyMembership],
  );

  const scopeKey = useMemo(
    () =>
      tenantOwnerScopeKey(
        context,
        authUserId,
        ownedByMyMembership ? { ownedByMyMembership: true } : undefined,
      ),
    [context, authUserId, ownedByMyMembership],
  );

  const canCreate = permissions.check(
    model,
    hydrateOwnedRecordForPermissions({ id: '', ...owner }, auth, context),
    'create',
  );

  const isOwnedRecord = useCallback((row: OwnedRecordKeys) => isOwnedBy(row, owner), [owner]);

  const canManageRecord = useCallback(
    (row: OwnedRecordKeys) =>
      isOwnedBy(row, owner) &&
      permissions.check(model, hydrateOwnedRecordForPermissions(row, auth, context), 'manage'),
    [model, owner, auth, context, permissions],
  );

  const isOwned = record ? isOwnedRecord(record) : false;
  const canManage = record ? canManageRecord(record) : false;

  return {
    context,
    owner,
    scopeKey,
    canCreate,
    isOwned,
    canManage,
    isOwnedRecord,
    canManageRecord,
  };
};
