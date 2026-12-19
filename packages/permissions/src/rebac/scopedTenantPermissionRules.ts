/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { separatedKey } from '@inixiative/field-map';
import { type ActionRule, type AdditionalRules, validateActionRule } from '@inixiative/permissions';
import type { BindableOwnerModel } from '@template/db/registries/polymorphicAxisPointsAt';
import { reasonRuleIsOffItsOwnSide } from '@template/permissions/rebac/ownSideCheck';
import { scopeRuleToTenant } from '@template/permissions/rebac/scopeRuleToTenant';
import { StoredPermissionRuleRefusedError } from '@template/permissions/rebac/storedPermissionRuleRefusedError';
import { actionsTenantMayExtend } from '@template/permissions/rebac/tenantPermissionRulesLens';
import type { SchemaMap } from '@template/permissions/rebac/types';
import { isPlainObject, pickBy } from 'lodash-es';

export type TenantPermissionRulesRow = {
  model: BindableOwnerModel;
  id: string;
  tenantPermissionRules: unknown;
};

export type TenantResourceBinding = {
  tenant: TenantPermissionRulesRow;
  resource: string;
};

type InvalidTenantPermissionRule = {
  tenantModel: BindableOwnerModel;
  tenantId: string;
  resource: string;
  action: string;
  message: string;
};

type ScopedTenantPermissionRulesOptions = {
  schemaMap: SchemaMap;
  rowRuleShapes?: Partial<Record<string, readonly Record<string, ActionRule>[]>>;
  onInvalidTenantPermissionRule?: (info: InvalidTenantPermissionRule) => void;
};

const orActionRules = (existing: ActionRule | undefined, next: ActionRule): ActionRule => {
  if (!existing) return next;
  if (isPlainObject(existing) && Array.isArray((existing as { any?: unknown }).any)) {
    return { any: [...(existing as { any: ActionRule[] }).any, next] };
  }
  return { any: [existing, next] };
};

const reportOrThrowInvalidTenantPermissionRule = (
  options: ScopedTenantPermissionRulesOptions,
  info: InvalidTenantPermissionRule,
) => {
  if (options.onInvalidTenantPermissionRule) {
    options.onInvalidTenantPermissionRule(info);
    return;
  }
  throw new StoredPermissionRuleRefusedError(
    `tenant ${info.tenantModel}:${info.tenantId} stored rule for \`${info.resource}.${info.action}\` is refused: ${info.message}`,
  );
};

const rulesForExtendableActions = (
  extendableActions: ReadonlySet<string>,
  rules: Record<string, ActionRule>,
): Record<string, ActionRule> => pickBy(rules, (_, action) => extendableActions.has(action));

const addScopedTenantRulesForResource = (
  additionalRules: AdditionalRules,
  tenant: TenantPermissionRulesRow,
  resource: string,
  extendableActions: ReadonlySet<string>,
  rules: Record<string, ActionRule>,
  options: ScopedTenantPermissionRulesOptions,
) => {
  const extendableRules = rulesForExtendableActions(extendableActions, rules);
  const rowRuleShapesToValidate: readonly (Record<string, ActionRule> | undefined)[] = [
    undefined,
    ...(options.rowRuleShapes?.[resource] ?? []),
  ];

  for (const [action, rule] of Object.entries(extendableRules)) {
    const reportOrThrowRuleIssue = (message: string) =>
      reportOrThrowInvalidTenantPermissionRule(options, {
        tenantModel: tenant.model,
        tenantId: tenant.id,
        resource,
        action,
        message,
      });

    const sideIssue = reasonRuleIsOffItsOwnSide(tenant.model, resource, rule);
    if (sideIssue) {
      reportOrThrowRuleIssue(sideIssue);
      continue;
    }

    const scopedRule = scopeRuleToTenant(tenant.model, tenant.id, resource, rule);
    const existingForResource = additionalRules[resource];
    const candidateResourceRules: Record<string, ActionRule> = {
      ...existingForResource,
      [action]: orActionRules(existingForResource?.[action], scopedRule),
    };
    const candidateAdditionalRules = [extendableRules, candidateResourceRules];

    let validationIssue: string | undefined;
    for (const rowRules of rowRuleShapesToValidate) {
      const [issue] = validateActionRule(scopedRule, {
        schemaMap: options.schemaMap,
        resource,
        action,
        ...(rowRules ? { rowRules } : {}),
        additionalRules: candidateAdditionalRules,
      }).errors;
      if (issue) {
        validationIssue = `${issue.path}: ${issue.message}`;
        break;
      }
    }
    if (validationIssue) {
      reportOrThrowRuleIssue(validationIssue);
      continue;
    }

    additionalRules[resource] = candidateResourceRules;
  }
};

/**
 * Compile `(tenant, resource)` bindings into a declarative `@inixiative/permissions`
 * `AdditionalRules` map where every accepted rule is wrapped in a tenant-scoping guard.
 */
export const scopedTenantPermissionRules = (
  bindings: readonly TenantResourceBinding[],
  options: ScopedTenantPermissionRulesOptions,
): AdditionalRules => {
  const additionalRules: AdditionalRules = {};
  const seen = new Set<string>();

  for (const { tenant, resource } of bindings) {
    if (tenant.tenantPermissionRules == null) continue;
    const key = separatedKey(tenant.model, tenant.id, resource);
    if (seen.has(key)) continue;
    seen.add(key);

    const extendableActions = new Set(actionsTenantMayExtend(tenant.model, resource));
    if (extendableActions.size === 0) continue;

    if (!isPlainObject(tenant.tenantPermissionRules)) {
      reportOrThrowInvalidTenantPermissionRule(options, {
        tenantModel: tenant.model,
        tenantId: tenant.id,
        resource,
        action: '*',
        message: 'tenantPermissionRules must be a plain object',
      });
      continue;
    }

    const rulesForResource = (tenant.tenantPermissionRules as Record<string, unknown>)[resource];
    if (rulesForResource == null) continue;
    if (!isPlainObject(rulesForResource)) {
      reportOrThrowInvalidTenantPermissionRule(options, {
        tenantModel: tenant.model,
        tenantId: tenant.id,
        resource,
        action: '*',
        message: `rules for \`${resource}\` must be a plain object`,
      });
      continue;
    }

    addScopedTenantRulesForResource(
      additionalRules,
      tenant,
      resource,
      extendableActions,
      rulesForResource as Record<string, ActionRule>,
      options,
    );
  }

  return additionalRules;
};
