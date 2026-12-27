/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { modelOf, relationsOf } from '@inixiative/field-map';
import { endpointKey, parseEndpointKey } from '@inixiative/json-rules';
import { type ActionRule, type AdditionalRules, validateActionRule } from '@inixiative/permissions';
import type { ModelName } from '@template/db/utils/modelNames';
import { tenantRowsAbove, tenantRowsOnParties } from '@template/db/utils/tenantRowsAbove';
import {
  scopedTenantPermissionRules,
  type TenantPermissionRulesRow,
  type TenantResourceBinding,
} from '@template/permissions/rebac/scopedTenantPermissionRules';
import { StoredPermissionRuleRefusedError } from '@template/permissions/rebac/storedPermissionRuleRefusedError';
import type { SchemaMap } from '@template/permissions/rebac/types';
import { undefinedIfEmpty } from '@template/shared/utils/undefinedIfEmpty';
import { isPlainObject } from 'es-toolkit';

const validateRecordOwnPermissionRules = (
  schemaMap: SchemaMap,
  resource: string,
  rowRules: Record<string, ActionRule>,
  additionalRules?: AdditionalRules,
) => {
  const extraForResource = additionalRules?.[resource];
  for (const [action, rule] of Object.entries(rowRules)) {
    const [issue] = validateActionRule(rule, {
      schemaMap,
      resource,
      action,
      rowRules,
      ...(extraForResource ? { additionalRules: [extraForResource] } : {}),
    }).errors;
    if (issue) {
      throw new StoredPermissionRuleRefusedError(
        `the record's own stored rule for \`${resource}.${action}\` is refused: ${issue.path}: ${issue.message}`,
      );
    }
  }
};

/**
 * Walk a hydrated record graph along `schemaMap`'s relations to:
 * 1. Bind every governing `User`/`Organization`/`Space` tenant (via `tenantRowsAbove` and
 *    `tenantRowsOnParties`) strictly to the `resource` each tenant governs, and compile them into a
 *    declarative `AdditionalRules` map.
 * 2. Validate every visited row's own `permissionRules` alongside those compiled `additionalRules`
 *    (throwing `StoredPermissionRuleRefusedError` so the API returns HTTP 409 rather than 500).
 */
export const additionalRulesForHydratedRecord = (
  schemaMap: SchemaMap,
  rootResource: string,
  rootRecord: Record<string, unknown>,
): AdditionalRules | undefined => {
  const { mapName, modelName: rootModel } = parseEndpointKey(rootResource, '');
  const fieldMap = mapName ? schemaMap.fieldMaps[mapName] : undefined;
  if (!fieldMap || !rootModel) return undefined;

  const visited = new WeakSet<object>();
  const bindings: TenantResourceBinding[] = [];
  const rowsWithPermissionRules: { resource: string; rowRules: Record<string, ActionRule> }[] = [];

  const collectTenantResourceBinding = (
    tenantModel: TenantPermissionRulesRow['model'],
    tenantRow: Record<string, unknown>,
    resource: string,
  ) => {
    if (typeof tenantRow.id !== 'string' || tenantRow.tenantPermissionRules == null) return;
    bindings.push({
      tenant: {
        model: tenantModel,
        id: tenantRow.id,
        tenantPermissionRules: tenantRow.tenantPermissionRules,
      },
      resource,
    });
  };

  const walkHydratedRecord = (modelName: string, row: Record<string, unknown>) => {
    if (visited.has(row)) return;
    visited.add(row);

    const resource = endpointKey({ fieldMap: mapName, model: modelName });
    if (row.permissionRules != null) {
      if (!isPlainObject(row.permissionRules)) {
        throw new StoredPermissionRuleRefusedError(
          `the record's own stored permissionRules for \`${resource}\` is refused: must be a plain object`,
        );
      }
      rowsWithPermissionRules.push({
        resource,
        rowRules: row.permissionRules as Record<string, ActionRule>,
      });
    }

    for (const { model: tenantModel, row: tenantRow } of tenantRowsAbove(row)) {
      collectTenantResourceBinding(tenantModel, tenantRow, resource);
    }

    if (!modelOf(fieldMap, modelName)) return;

    for (const { model: tenantModel, row: tenantRow } of tenantRowsOnParties(
      modelName as ModelName,
      row,
    )) {
      collectTenantResourceBinding(tenantModel, tenantRow, resource);
    }

    for (const relation of relationsOf(fieldMap, modelName)) {
      const value = row[relation.field];
      if (!value) continue;
      if (relation.isList) {
        if (Array.isArray(value)) {
          for (const item of value) {
            if (isPlainObject(item)) {
              walkHydratedRecord(relation.targetModel, item as Record<string, unknown>);
            }
          }
        }
      } else if (isPlainObject(value)) {
        walkHydratedRecord(relation.targetModel, value as Record<string, unknown>);
      }
    }
  };

  walkHydratedRecord(rootModel, rootRecord);

  const additionalRules =
    bindings.length > 0 ? scopedTenantPermissionRules(bindings, { schemaMap }) : undefined;

  for (const { resource, rowRules } of rowsWithPermissionRules) {
    validateRecordOwnPermissionRules(schemaMap, resource, rowRules, additionalRules);
  }

  return undefinedIfEmpty(additionalRules);
};
