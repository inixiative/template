/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:authz
 */
import { fieldOf } from '@inixiative/field-map';
import { andWhere, executePrismaPlan, toPrisma } from '@inixiative/json-rules';
import {
  type AccessorName,
  accessorOfResource,
  Prisma,
  resourceOfModel,
  toAccessor,
  toModelName,
} from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import {
  BIND_NAME_BY_OWNER_MODEL,
  type BindableOwnerModel,
} from '@template/db/registries/polymorphicAxisPointsAt';
import { type ActionRule, makeAdmittedRecords, schemaMap } from '@template/permissions/rebac';
import { reachableResourcesFrom } from '@template/permissions/rebac/reachableResources';
import {
  scopedTenantPermissionRules,
  type TenantPermissionRulesRow,
} from '@template/permissions/rebac/tenantPermissionRules';
import { actionsTenantMayExtend } from '@template/permissions/rebac/tenantPermissionRulesLens';
import { LogScope, log } from '@template/shared/logger';
import type { Context } from 'hono';
import { isPlainObject } from 'lodash-es';
import { pseudoRecordOfSubmodel } from '#/lib/permissions/pseudoRecordOfSubmodel';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import type { AppEnv } from '#/types/appEnv';

const TENANT_MODELS = Object.keys(BIND_NAME_BY_OWNER_MODEL) as BindableOwnerModel[];

const reflectAdmittedRecords = makeAdmittedRecords(schemaMap, {
  onInvalidStoredRule: ({ resource, action, source, error }) => {
    log.warn(
      `Quarantined invalid stored permission rule on ${resource}.${action} (${source}): ${error.message}`,
      LogScope.auth,
    );
  },
});

export type AdmittedRecordsWhereOptions = {
  bridgeData?: Record<string, Record<string, unknown>[]>;
};

const fetchTenantsWithPermissionRules = async (
  c: Context<AppEnv>,
  extendableResources: ReadonlySet<string>,
): Promise<TenantPermissionRulesRow[]> => {
  const db = c.get('db');
  const activeTenantModels = TENANT_MODELS.filter((tenantModel) => {
    for (const resource of extendableResources) {
      if (actionsTenantMayExtend(tenantModel, resource).length > 0) return true;
    }
    return false;
  });
  if (activeTenantModels.length === 0) return [];

  const perTenantModel = await Promise.all(
    activeTenantModels.map(async (tenantModel) => {
      const rows = (await db.delegate(toAccessor(tenantModel)).findMany({
        where: { tenantPermissionRules: { not: Prisma.DbNull } },
        select: { id: true, tenantPermissionRules: true },
      })) as { id: string; tenantPermissionRules: unknown }[];
      return rows.map((row) => ({ model: tenantModel, ...row }));
    }),
  );
  return perTenantModel.flat();
};

const fetchDistinctRowRuleShapes = async (
  c: Context<AppEnv>,
  reachableResources: ReadonlySet<string>,
): Promise<Record<string, readonly Record<string, ActionRule>[]> | undefined> => {
  const resourcesWithColumn = [...reachableResources].filter(
    (resource) =>
      fieldOf(prismaMap, toModelName(accessorOfResource(resource)), 'permissionRules') !==
      undefined,
  );
  if (resourcesWithColumn.length === 0) return undefined;

  const db = c.get('db');
  const shapesByResource: Record<string, readonly Record<string, ActionRule>[]> = {};
  await Promise.all(
    resourcesWithColumn.map(async (resource) => {
      const rows = (await db.delegate(accessorOfResource(resource)).findMany({
        where: { permissionRules: { not: Prisma.DbNull } },
        select: { permissionRules: true },
        distinct: ['permissionRules'],
      })) as { permissionRules: unknown }[];
      shapesByResource[resource] = rows
        .map((row) => row.permissionRules)
        .filter((value): value is Record<string, ActionRule> => isPlainObject(value));
    }),
  );
  return shapesByResource;
};

const fetchScopedTenantPermissionRules = async (
  c: Context<AppEnv>,
  reachableResources: ReadonlySet<string>,
  rowRuleShapes?: Record<string, readonly Record<string, ActionRule>[]>,
) => {
  const extendableResources = new Set<string>();
  for (const resource of reachableResources) {
    if (
      TENANT_MODELS.some((tenantModel) => actionsTenantMayExtend(tenantModel, resource).length > 0)
    ) {
      extendableResources.add(resource);
    }
  }
  if (extendableResources.size === 0) return undefined;

  const tenants = await fetchTenantsWithPermissionRules(c, extendableResources);
  if (tenants.length === 0) return undefined;

  const additionalRules = scopedTenantPermissionRules(tenants, {
    schemaMap,
    resources: extendableResources,
    rowRuleShapes,
    onInvalidTenantPermissionRule: ({ tenantModel, tenantId, resource, action, message }) => {
      log.warn(
        `Quarantined invalid tenant permission rule on ${tenantModel}:${tenantId} for ${resource}.${action}: ${message}`,
        LogScope.auth,
      );
    },
  });
  return Object.keys(additionalRules).length > 0 ? additionalRules : undefined;
};

/**
 * Reflect `actionOrRule` for the request's actor (`permix`) on `model` into a Prisma `where`
 * predicate via `@inixiative/permissions` `makeRebacAdmittedRecords` + `@inixiative/json-rules`
 * `toPrisma` + `executePrismaPlan`.
 */
export const fetchAdmittedRecordsWhere = async (
  c: Context<AppEnv>,
  model: AccessorName,
  actionOrRule: ActionRule = 'read',
  options?: AdmittedRecordsWhereOptions,
): Promise<Record<string, unknown>> => {
  const permix = c.get('permix');
  const resource = resourceOfModel(model);

  let additionalRules: ReturnType<typeof scopedTenantPermissionRules> | undefined;
  let rowRuleShapes: Record<string, readonly Record<string, ActionRule>[]> | undefined;
  if (!permix.isSuperadmin()) {
    const reachableResources = reachableResourcesFrom(
      schemaMap,
      resource,
      typeof actionOrRule === 'string' ? undefined : actionOrRule,
    );
    rowRuleShapes = await fetchDistinctRowRuleShapes(c, reachableResources);
    additionalRules = await fetchScopedTenantPermissionRules(c, reachableResources, rowRuleShapes);
  }

  const condition = reflectAdmittedRecords(permix, model, actionOrRule, {
    ...(options?.bridgeData ? { bridgeData: options.bridgeData } : {}),
    ...(additionalRules ? { additionalRules } : {}),
    ...(rowRuleShapes ? { rowRuleShapes } : {}),
  });

  const plan = toPrisma(condition, { map: prismaMap, model: toModelName(model) });
  return executePrismaPlan(plan, c.get('db') as unknown as Record<string, object>);
};

/**
 * Combine `submodelOwnerWhere(c)` with reflected authorization (`fetchAdmittedRecordsWhere`) for
 * owner-scoped submodel list routes (e.g. `/organization/:id/projects`, `/spaceUser/:id/artifacts`).
 */
export const fetchSubmodelAdmittedRecordsWhere = async (
  c: Context<AppEnv>,
  actionOrRule: ActionRule = 'read',
): Promise<Record<string, unknown>> => {
  const { submodel } = pseudoRecordOfSubmodel(c);
  const ownerWhere = submodelOwnerWhere(c);
  const admittedWhere = await fetchAdmittedRecordsWhere(c, submodel, actionOrRule);
  return andWhere([ownerWhere, admittedWhere]);
};
