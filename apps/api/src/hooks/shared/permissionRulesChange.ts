/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz, primitive:caching
 * @uses infrastructure:prisma
 */
import type { DbAction } from '@template/db';
import { isEqual } from 'lodash-es';
import { type HookRow, isDeleteAction } from '#/hooks/shared/hookRows';

const notDeletedPermissionRulesOf = (
  column: 'tenantPermissionRules' | 'permissionRules',
  row?: HookRow,
) => (!row || row.deletedAt || row[column] == null ? null : { id: row.id, rules: row[column] });

const isPermissionRulesColumnChange = (
  column: 'tenantPermissionRules' | 'permissionRules',
  action: DbAction,
  { previous, result }: { previous?: HookRow; result?: HookRow },
): boolean => {
  if (previous && previous[column] === undefined) return true;
  if (result && result[column] === undefined) return true;
  if (isDeleteAction(action))
    return notDeletedPermissionRulesOf(column, previous ?? result) !== null;
  return !isEqual(
    notDeletedPermissionRulesOf(column, previous),
    notDeletedPermissionRulesOf(column, result),
  );
};

export const isTenantPermissionRulesChange = (
  action: DbAction,
  pair: { previous?: HookRow; result?: HookRow },
): boolean => isPermissionRulesColumnChange('tenantPermissionRules', action, pair);

export const isRowPermissionRulesChange = (
  action: DbAction,
  pair: { previous?: HookRow; result?: HookRow },
): boolean => isPermissionRulesColumnChange('permissionRules', action, pair);
