/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { modelOf, relationsOf } from '@inixiative/field-map';
import { endpointKey, parseEndpointKey } from '@inixiative/json-rules';
import { type ActionRule, type AdditionalRules, validateActionRule } from '@inixiative/permissions';
import { isBindableOwnerModel } from '@template/db/registries/polymorphicAxisPointsAt';
import type { ModelName } from '@template/db/utils/modelNames';
import { tenantRowsAbove, tenantRowsOnSides } from '@template/db/utils/tenantRowsAbove';
import { StoredPermissionRuleRefusedError } from '@template/permissions/rebac/storedPermissionRuleRefusedError';
import {
  scopedTenantPermissionRulesForBindings,
  type TenantPermissionRulesRow,
} from '@template/permissions/rebac/tenantPermissionRules';
import type { SchemaMap } from '@template/permissions/rebac/types';
import { isPlainObject } from 'lodash-es';

const validateRecordOwnPermissionRules = (
  schemaMap: SchemaMap,
  resource: string,
  record: Record<string, unknown>,
  additionalRules?: AdditionalRules,
) => {
  if (!isPlainObject(record.permissionRules)) return;
  const rowRules = record.permissionRules as Record<string, ActionRule>;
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
 * 1. Bind every governing `User`/`Organization`/`Space` tenant (via `tenantRowsAbove` for
 *    non-member-owned rows and `tenantRowsOnSides` for sided records) strictly to the `resource`
 *    each tenant governs, and compile them into a declarative `AdditionalRules` map.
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
  const bindings: { tenant: TenantPermissionRulesRow; resource: string }[] = [];
  const rowsWithPermissionRules: { resource: string; row: Record<string, unknown> }[] = [];

  const collectTenantBinding = (
    tenantModel: TenantPermissionRulesRow['model'],
    tenantRow: Record<string, unknown>,
    resource: string,
  ) => {
    if (typeof tenantRow.id !== 'string' || !isPlainObject(tenantRow.tenantPermissionRules)) return;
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
    if (isPlainObject(row.permissionRules)) {
      rowsWithPermissionRules.push({ resource, row });
    }

    // Tenant rules above a record apply only when it is not owned by a member (OrganizationUser /
    // SpaceUser) or Integration — matching `tenantRowsAbove` + `scopeRuleToAboveTenant`.
    if (typeof row.ownerModel !== 'string' || isBindableOwnerModel(row.ownerModel)) {
      for (const { model: tenantModel, row: tenantRow } of tenantRowsAbove(row)) {
        collectTenantBinding(tenantModel, tenantRow, resource);
      }
    }
    if (modelOf(fieldMap, modelName)) {
      for (const { model: tenantModel, row: tenantRow } of tenantRowsOnSides(
        modelName as ModelName,
        row,
      )) {
        collectTenantBinding(tenantModel, tenantRow, resource);
      }
    }

    if (!modelOf(fieldMap, modelName)) return;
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
    bindings.length > 0
      ? scopedTenantPermissionRulesForBindings(bindings, { schemaMap })
      : undefined;

  for (const { resource, row } of rowsWithPermissionRules) {
    validateRecordOwnPermissionRules(schemaMap, resource, row, additionalRules);
  }

  return additionalRules && Object.keys(additionalRules).length > 0 ? additionalRules : undefined;
};
