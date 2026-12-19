/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz, primitive:caching
 * @uses infrastructure:prisma
 */
import { DbAction } from '@template/db';
import { isEqual } from 'lodash-es';
import type { HookRow } from '#/hooks/shared/hookRows';

const visibleTenantPermissionRules = (row?: HookRow) =>
  !row || row.deletedAt || row.tenantPermissionRules == null
    ? null
    : { id: row.id, rules: row.tenantPermissionRules };

export const isTenantPermissionRulesChange = (
  action: DbAction,
  { previous, result }: { previous?: HookRow; result?: HookRow },
): boolean => {
  if (previous && previous.tenantPermissionRules === undefined) return true;
  if (result && result.tenantPermissionRules === undefined) return true;
  if (action === DbAction.delete || action === DbAction.deleteMany)
    return visibleTenantPermissionRules(previous ?? result) !== null;
  return !isEqual(visibleTenantPermissionRules(previous), visibleTenantPermissionRules(result));
};
