/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { hasColumn as fieldHasColumn, fieldOf } from '@inixiative/field-map';
import { type Condition, Operator } from '@inixiative/json-rules';
import {
  type ActionRule,
  type AdditionalRules,
  makeKindRules,
  validateActionRule,
} from '@inixiative/permissions';
import { prismaMap } from '@template/db/generated/prismaMap';
import type { BindableOwnerModel } from '@template/db/registries/polymorphicAxisPointsAt';
import { schemaMapWithoutPermissions } from '@template/db/schemaMap';
import { accessorOfResource, type ModelName, toModelName } from '@template/db/utils/modelNames';
import {
  axesOtherThanOwnerOf,
  relationToKindOnAxis,
} from '@template/db/utils/polymorphicAxesOtherThanOwner';
import { relationsToTenantOnSides } from '@template/db/utils/tenantRowsAbove';
import { StandardAction } from '@template/permissions/client';
import { isNull } from '@template/permissions/rebac/rebacSchemaRules';
import { StoredPermissionRuleRefusedError } from '@template/permissions/rebac/storedPermissionRuleRefusedError';
import { actionsTenantMayExtend } from '@template/permissions/rebac/tenantPermissionRulesLens';
import type { SchemaMap } from '@template/permissions/rebac/types';
import { castArray, isPlainObject } from 'lodash-es';

const kindRules = makeKindRules(schemaMapWithoutPermissions);
const standardActions: readonly string[] = Object.values(StandardAction);

type SideCheck = { rel: string; action: string };

export type TenantPermissionRulesRow = {
  model: BindableOwnerModel;
  id: string;
  tenantPermissionRules: unknown;
};

type InvalidTenantPermissionRule = {
  tenantModel: BindableOwnerModel;
  tenantId: string;
  resource: string;
  action: string;
  rule: unknown;
  message: string;
};

type ScopedTenantPermissionRulesOptions = {
  schemaMap: SchemaMap;
  /**
   * Optional set of resource names to include (e.g. `relationDelegationResources(...)`). When
   * provided, tenant rules on other resources are skipped without validating or reporting them.
   */
  resources?: ReadonlySet<string>;
  /**
   * Optional per-resource `permissionRules` shapes (e.g. from `Contact` rows) to cross-check
   * against each candidate tenant rule so a cycle between one tenant and a row shape quarantines
   * only that tenant's rule rather than invalidating other tenants' rules in the merged `any`.
   */
  rowRuleShapes?: Partial<Record<string, readonly Record<string, ActionRule>[]>>;
  /**
   * When provided, invalid or off-side tenant rules are reported here and dropped instead of
   * throwing `StoredPermissionRuleRefusedError`. Reflection uses this to quarantine bad rules;
   * single-record `check()` leaves it omitted so invalid stored rules fail loudly (409).
   */
  onInvalidTenantPermissionRule?: (info: InvalidTenantPermissionRule) => void;
};

const isSideCheck = (part: unknown): part is SideCheck =>
  isPlainObject(part) &&
  typeof (part as SideCheck).rel === 'string' &&
  standardActions.includes((part as SideCheck).action);

/** The check on a side that a rule holds: `{ rel, action }` asking read, operate, manage or own, alone or in the rule's own `all`. */
export const sideCheckHeldBy = (rule: unknown): SideCheck | undefined => {
  const all = isPlainObject(rule) ? (rule as { all?: unknown }).all : undefined;
  return castArray(all ?? rule).find(isSideCheck);
};

/** Why a tenant's rule for a record with sides is refused: it holds no check on one of that tenant's own sides. Undefined when it does, or the record has none. */
export const reasonRuleIsOffItsOwnSide = (
  tenantModel: BindableOwnerModel,
  resource: string,
  rule: unknown,
): string | undefined => {
  const ownSides = relationsToTenantOnSides(toModelName(accessorOfResource(resource)), tenantModel);
  if (!ownSides.length || ownSides.includes(sideCheckHeldBy(rule)?.rel ?? '')) return undefined;
  const checks = ownSides.map((relation) => `{ rel: '${relation}', action }`).join(' or ');
  return `a ${tenantModel}'s rule here holds a check on its own side, asking read, operate, manage or own: ${checks}`;
};

const hasToOneRelation = (model: ModelName, name: string): boolean => {
  const field = fieldOf(prismaMap, model, name);
  return Boolean(field && field.kind === 'object' && !field.isList);
};

const hasModelColumn = (model: ModelName, name: string): boolean => {
  const field = fieldOf(prismaMap, model, name);
  return Boolean(field && fieldHasColumn(field));
};

const scopeRuleToSideTenant = (
  tenantModel: BindableOwnerModel,
  tenantId: string,
  resource: string,
  model: ModelName,
  rule: ActionRule,
): ActionRule | null => {
  const relations = relationsToTenantOnSides(model, tenantModel);
  const sideRelation = sideCheckHeldBy(rule)?.rel;
  if (!sideRelation || !relations.includes(sideRelation)) return null;

  const axis = axesOtherThanOwnerOf(model).find(
    (entry) => relationToKindOnAxis(model, entry, tenantModel) === sideRelation,
  );
  if (!axis) return null;

  const allowedParties =
    tenantModel === 'Organization'
      ? (['Organization', 'Space'] as const)
      : ([tenantModel] as const);
  const axisField = fieldOf(prismaMap, model, axis.field);
  const axisValues: readonly string[] =
    axisField?.kind === 'enum' && axisField.values ? axisField.values : [];
  const validParties = allowedParties.filter((party) => axisValues.includes(party));
  if (validParties.length === 0) return null;

  return {
    all: [
      kindRules.ruleKindIsOneOf(resource, axis.field, [...validParties]),
      { rule: { field: `${sideRelation}.id`, operator: Operator.equals, value: tenantId } },
      rule,
    ],
  };
};

const scopeRuleToAboveTenant = (
  tenantModel: BindableOwnerModel,
  tenantId: string,
  resource: string,
  model: ModelName,
  rule: ActionRule,
): ActionRule | null => {
  const ownerModelField = fieldOf(prismaMap, model, 'ownerModel');
  const ownerValues =
    ownerModelField?.kind === 'enum' && ownerModelField.values ? ownerModelField.values : null;

  const ownerGuard = (allowed: readonly string[]): ActionRule[] | null => {
    if (!ownerValues) return [];
    const matched = ownerValues.filter((value) => allowed.includes(value));
    if (matched.length === 0) return null;
    return [kindRules.ruleKindIsOneOf(resource, 'ownerModel', matched)];
  };

  if (tenantModel === 'Space') {
    if (!hasToOneRelation(model, 'space')) return null;
    const guards = ownerGuard(['Space']);
    if (!guards) return null;
    return {
      all: [
        ...guards,
        { rule: { field: 'space.id', operator: Operator.equals, value: tenantId } },
        rule,
      ],
    };
  }

  if (tenantModel === 'Organization') {
    const organizationBranches: ActionRule[] = [
      ...(hasToOneRelation(model, 'organization')
        ? [{ rule: { field: 'organization.id', operator: Operator.equals, value: tenantId } }]
        : []),
      ...(hasToOneRelation(model, 'space')
        ? [{ rule: { field: 'space.organization.id', operator: Operator.equals, value: tenantId } }]
        : []),
    ];
    if (!organizationBranches.length) return null;
    const guards = ownerGuard(['Organization', 'Space']);
    if (!guards) return null;
    const organizationBranch =
      organizationBranches.length === 1
        ? organizationBranches[0]
        : ({ any: organizationBranches } as ActionRule);
    if (!organizationBranch) return null;
    return { all: [...guards, organizationBranch, rule] };
  }

  // User tenant: applies only to records not held by an organization or space.
  if (!hasToOneRelation(model, 'user')) return null;
  if (ownerValues) {
    const guards = ownerGuard(['User']);
    if (!guards) return null;
    return {
      all: [
        ...guards,
        { rule: { field: 'user.id', operator: Operator.equals, value: tenantId } },
        rule,
      ],
    };
  }

  const userScopeConditions: Condition[] = [
    { field: 'user.id', operator: Operator.equals, value: tenantId },
    ...(hasModelColumn(model, 'organizationId') ? [isNull('organizationId')] : []),
    ...(hasModelColumn(model, 'spaceId') ? [isNull('spaceId')] : []),
  ];
  return {
    all: [
      {
        rule:
          userScopeConditions.length === 1
            ? (userScopeConditions[0] as Condition)
            : { all: userScopeConditions },
      },
      rule,
    ],
  };
};

const scopeRuleToTenant = (
  tenantModel: BindableOwnerModel,
  tenantId: string,
  resource: string,
  rule: ActionRule,
): ActionRule | null => {
  const model = toModelName(accessorOfResource(resource));
  return relationsToTenantOnSides(model, tenantModel).length > 0
    ? scopeRuleToSideTenant(tenantModel, tenantId, resource, model, rule)
    : scopeRuleToAboveTenant(tenantModel, tenantId, resource, model, rule);
};

const orActionRules = (existing: ActionRule | undefined, next: ActionRule): ActionRule => {
  if (!existing) return next;
  if (typeof existing === 'object' && 'any' in existing && Array.isArray(existing.any)) {
    return { any: [...existing.any, next] };
  }
  return { any: [existing, next] };
};

const reportOrThrowInvalid = (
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

const addScopedTenantRulesForResource = (
  additionalRules: AdditionalRules,
  tenant: TenantPermissionRulesRow,
  resource: string,
  rules: Record<string, ActionRule>,
  options: ScopedTenantPermissionRulesOptions,
) => {
  const allowedActions = new Set(actionsTenantMayExtend(tenant.model, resource));
  const rowShapes = options.rowRuleShapes?.[resource];

  for (const [action, rule] of Object.entries(rules)) {
    // Rules hidden by the tenant's lens widen nothing — cut through the lens, never throw 409.
    if (!allowedActions.has(action)) continue;

    const sideIssue = reasonRuleIsOffItsOwnSide(tenant.model, resource, rule);
    if (sideIssue) {
      reportOrThrowInvalid(options, {
        tenantModel: tenant.model,
        tenantId: tenant.id,
        resource,
        action,
        rule,
        message: sideIssue,
      });
      continue;
    }

    const scoped = scopeRuleToTenant(tenant.model, tenant.id, resource, rule);
    if (!scoped) continue;

    // Validate against this tenant's own rules AND the accumulated additionalRules (plus any
    // rowRuleShapes on `resource`) so a cross-tenant or row-vs-tenant delegation cycle refuses
    // only this offending rule without poisoning valid rules from other tenants.
    const existingForResource = additionalRules[resource];
    const candidateResourceRules: Record<string, ActionRule> = {
      ...existingForResource,
      [action]: orActionRules(existingForResource?.[action], scoped),
    };
    const candidateAdditionalRules = [rules, candidateResourceRules];
    const [issue] = validateActionRule(scoped, {
      schemaMap: options.schemaMap,
      resource,
      action,
      additionalRules: candidateAdditionalRules,
    }).errors;
    if (issue) {
      reportOrThrowInvalid(options, {
        tenantModel: tenant.model,
        tenantId: tenant.id,
        resource,
        action,
        rule,
        message: `${issue.path}: ${issue.message}`,
      });
      continue;
    }

    if (rowShapes?.length) {
      let rowConflict: string | null = null;
      for (const shape of rowShapes) {
        const [shapeIssue] = validateActionRule(scoped, {
          schemaMap: options.schemaMap,
          resource,
          action,
          rowRules: shape,
          additionalRules: candidateAdditionalRules,
        }).errors;
        if (shapeIssue) {
          rowConflict = `${shapeIssue.path}: ${shapeIssue.message}`;
          break;
        }
      }
      if (rowConflict) {
        reportOrThrowInvalid(options, {
          tenantModel: tenant.model,
          tenantId: tenant.id,
          resource,
          action,
          rule,
          message: rowConflict,
        });
        continue;
      }
    }

    additionalRules[resource] = candidateResourceRules;
  }
};

/**
 * Compile hydrated/fetched `tenantPermissionRules` rows into a declarative `@inixiative/permissions`
 * `AdditionalRules` map where every tenant rule is wrapped in a tenant-scoping guard.
 */
export const scopedTenantPermissionRules = (
  tenants: readonly TenantPermissionRulesRow[],
  options: ScopedTenantPermissionRulesOptions,
): AdditionalRules => {
  const additionalRules: AdditionalRules = {};
  const seen = new Set<string>();

  for (const tenant of tenants) {
    if (!isPlainObject(tenant.tenantPermissionRules)) continue;
    const key = `${tenant.model}:${tenant.id}`;
    if (seen.has(key)) continue;
    seen.add(key);

    for (const [resource, rawRules] of Object.entries(
      tenant.tenantPermissionRules as Record<string, unknown>,
    )) {
      if (options.resources && !options.resources.has(resource)) continue;
      if (!isPlainObject(rawRules)) continue;
      addScopedTenantRulesForResource(
        additionalRules,
        tenant,
        resource,
        rawRules as Record<string, ActionRule>,
        options,
      );
    }
  }

  return additionalRules;
};

/**
 * Compile `tenantPermissionRules` for explicit `(tenant, resource)` pairs gathered from a hydrated
 * record graph. Binding each tenant to only the resource it actually governs prevents an unrelated
 * tenant (e.g. a cross-org `ArtifactPermission` grantee) from having its rules validated or applied
 * on another tenant's resource.
 */
export const scopedTenantPermissionRulesForBindings = (
  bindings: readonly { tenant: TenantPermissionRulesRow; resource: string }[],
  options: ScopedTenantPermissionRulesOptions,
): AdditionalRules => {
  const additionalRules: AdditionalRules = {};
  const seen = new Set<string>();

  for (const { tenant, resource } of bindings) {
    if (!isPlainObject(tenant.tenantPermissionRules)) continue;
    const key = `${tenant.model}:${tenant.id}:${resource}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const rawRules = (tenant.tenantPermissionRules as Record<string, unknown>)[resource];
    if (!isPlainObject(rawRules)) continue;
    addScopedTenantRulesForResource(
      additionalRules,
      tenant,
      resource,
      rawRules as Record<string, ActionRule>,
      options,
    );
  }

  return additionalRules;
};
